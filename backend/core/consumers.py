import json
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.utils import timezone

from .models import Delivery, Volunteer, VolunteerLocation


class DeliveryTrackingConsumer(AsyncWebsocketConsumer):
    """Broadcasts live volunteer GPS coordinates & delivery status to NGO, Donor, and Admin."""

    async def connect(self):
        self.delivery_id = self.scope["url_route"]["kwargs"]["delivery_id"]
        self.group_name = f"delivery_{self.delivery_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        if not text_data:
            return
        try:
            data = json.loads(text_data)
            lat = float(data["latitude"])
            lng = float(data["longitude"])
            volunteer_id = int(data["volunteer_id"])
            accuracy = data.get("accuracy_meters")
            await self.save_location(volunteer_id, int(self.delivery_id), lat, lng, accuracy)
            await self.channel_layer.group_send(
                self.group_name,
                {
                    "type": "location_update",
                    "payload": {
                        "delivery_id": int(self.delivery_id),
                        "volunteer_id": volunteer_id,
                        "latitude": lat,
                        "longitude": lng,
                        "recorded_at": timezone.now().isoformat(),
                    },
                },
            )
        except Exception:
            pass

    async def location_update(self, event):
        await self.send(text_data=json.dumps({"event": "location_update", "data": event["payload"]}))

    async def status_update(self, event):
        await self.send(text_data=json.dumps({"event": "status_update", "data": event["payload"]}))

    @database_sync_to_async
    def save_location(self, volunteer_id, delivery_id, lat, lng, accuracy):
        volunteer = Volunteer.objects.filter(id=volunteer_id).first()
        if not volunteer:
            return
        volunteer.current_latitude = lat
        volunteer.current_longitude = lng
        volunteer.last_location_update = timezone.now()
        volunteer.is_tracking_enabled = True
        volunteer.save(update_fields=["current_latitude", "current_longitude", "last_location_update", "is_tracking_enabled"])
        delivery = Delivery.objects.filter(id=delivery_id).first()
        VolunteerLocation.objects.create(
            volunteer=volunteer,
            delivery=delivery,
            latitude=lat,
            longitude=lng,
            accuracy_meters=accuracy,
        )


class NotificationConsumer(AsyncWebsocketConsumer):
    """Pushes real-time match, assignment, and expiry alerts to a logged-in user."""

    async def connect(self):
        self.user_id = self.scope["url_route"]["kwargs"]["user_id"]
        self.group_name = f"notifications_{self.user_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def notify_message(self, event):
        await self.send(text_data=json.dumps({"event": "notification", "data": event["payload"]}))


class LiveUpdatesConsumer(AsyncWebsocketConsumer):
    """Broadcasts platform-wide real-time data change events (new donations, requests, deliveries, stats)."""

    group_name = "live_updates"

    async def connect(self):
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def data_update(self, event):
        await self.send(text_data=json.dumps({"event": "data_update", "data": event["payload"]}))

from django.urls import re_path
from . import consumers

websocket_urlpatterns = [
    re_path(r"ws/tracking/delivery/(?P<delivery_id>\d+)/$", consumers.DeliveryTrackingConsumer.as_asgi()),
    re_path(r"ws/notifications/(?P<user_id>\d+)/$", consumers.NotificationConsumer.as_asgi()),
    re_path(r"ws/live/$", consumers.LiveUpdatesConsumer.as_asgi()),
]

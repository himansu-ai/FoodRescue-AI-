from datetime import timedelta
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.utils import timezone

from core.models import (
    Delivery,
    Donor,
    Feedback,
    FoodDonation,
    FoodRequest,
    NGO,
    User,
    Volunteer,
)
from core.services import create_notification, run_ai_ngo_matching


class Command(BaseCommand):
    help = "Seed FoodRescue with realistic Bhubaneswar demo data for MCA viva presentation."

    def handle(self, *args, **options):
        now = timezone.now()

        # Admin
        admin_user, created = User.objects.get_or_create(
            username="admin",
            defaults={
                "email": "admin@foodrescue.in",
                "full_name": "FoodRescue Administrator",
                "phone": "+91 9876543200",
                "role": "admin",
                "is_verified": True,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created:
            admin_user.set_password("admin123")
            admin_user.save()

        # Donors (Bhubaneswar landmarks)
        donor_specs = [
            ("donor1", "donor1@foodrescue.in", "Royal Spice Kitchen", "restaurant",
             "Saheed Nagar, Janpath, Bhubaneswar", 20.2961, 85.8435, "751007"),
            ("donor2", "donor2@foodrescue.in", "Kalinga Grand Hotel", "hotel",
             "Jaydev Vihar Square, Bhubaneswar", 20.2995, 85.8180, "751013"),
        ]
        donors = []
        for uname, email, org, dtype, addr, lat, lng, pin in donor_specs:
            u, c = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "full_name": f"{org} Manager",
                    "phone": "+91 9437011223",
                    "role": "donor",
                    "is_verified": True,
                },
            )
            if c:
                u.set_password("donor123")
                u.save()
            d, _ = Donor.objects.get_or_create(
                user=u,
                defaults={
                    "organization_name": org,
                    "donor_type": dtype,
                    "address": addr,
                    "city": "Bhubaneswar",
                    "pincode": pin,
                    "latitude": Decimal(str(lat)),
                    "longitude": Decimal(str(lng)),
                    "maps_link": f"https://www.google.com/maps?q={lat},{lng}",
                    "fssai_license": "FSSAI-OD-2026-8812",
                    "total_donations_count": 3,
                    "total_packets_donated": 140,
                },
            )
            donors.append(d)

        # NGOs (Bhubaneswar shelters)
        ngo_specs = [
            ("ngo1", "ngo1@foodrescue.in", "Hope Foundation Odisha",
             "Unit 4, Madhusudan Nagar, Bhubaneswar", 20.2898, 85.8330, 50, ["vegetarian", "vegan", "bakery"], 120),
            ("ngo2", "ngo2@foodrescue.in", "Asha Seva Trust",
             "Rasulgarh Industrial Area, Bhubaneswar", 20.2950, 85.8620, 65, ["all"], 150),
            ("ngo3", "ngo3@foodrescue.in", "Kalinga Care Home",
             "Patia Station Road, Bhubaneswar", 20.3533, 85.8240, 30, ["vegetarian", "packaged"], 80),
        ]
        ngos = []
        for uname, email, org, addr, lat, lng, req_q, cats, cap in ngo_specs:
            u, c = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "full_name": f"{org} Coordinator",
                    "phone": "+91 9437022334",
                    "role": "ngo",
                    "is_verified": True,
                },
            )
            if c:
                u.set_password("ngo123")
                u.save()
            n, _ = NGO.objects.get_or_create(
                user=u,
                defaults={
                    "organization_name": org,
                    "registration_number": f"NGO-OD-{uname.upper()}",
                    "description": "Serving hot nutritious meals to underserved families and shelter homes daily.",
                    "address": addr,
                    "city": "Bhubaneswar",
                    "pincode": "751001",
                    "latitude": Decimal(str(lat)),
                    "longitude": Decimal(str(lng)),
                    "maps_link": f"https://www.google.com/maps?q={lat},{lng}",
                    "required_quantity": req_q,
                    "preferred_categories": cats,
                    "serving_capacity": cap,
                    "is_accepting_donations": True,
                    "total_received_packets": 85,
                },
            )
            ngos.append(n)

        # Volunteers (GPS spread across Bhubaneswar to clearly showcase Nearest-Volunteer AI!)
        vol_specs = [
            ("volunteer1", "vol1@foodrescue.in", "Rahul Nayak", "bike", "OD-02-AB-4321",
             20.2940, 85.8400, "available", 4.9, 14),  # Closest to Saheed Nagar (~0.4 km)
            ("volunteer2", "vol2@foodrescue.in", "Priya Mohanty", "scooter", "OD-02-CD-8890",
             20.3050, 85.8220, "available", 4.8, 9),   # Near Jaydev Vihar (~2.4 km)
            ("volunteer3", "vol3@foodrescue.in", "Suresh Behera", "van", "OD-02-EF-1024",
             20.3480, 85.8190, "available", 4.7, 21),  # Near Patia (~6.3 km)
            ("volunteer4", "vol4@foodrescue.in", "Amit Das", "bike", "OD-02-GH-5566",
             20.2965, 85.8450, "busy", 4.9, 18),       # Very close, BUT BUSY -> AI skips him!
        ]
        vols = []
        for uname, email, name, vtype, vnum, lat, lng, avail, rating, done in vol_specs:
            u, c = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "full_name": name,
                    "phone": "+91 9861033445",
                    "role": "volunteer",
                    "is_verified": True,
                },
            )
            if c:
                u.set_password("vol123")
                u.save()
            v, _ = Volunteer.objects.get_or_create(
                user=u,
                defaults={
                    "vehicle_type": vtype,
                    "vehicle_number": vnum,
                    "city": "Bhubaneswar",
                    "availability_status": avail,
                    "current_latitude": Decimal(str(lat)),
                    "current_longitude": Decimal(str(lng)),
                    "last_location_update": now,
                    "is_tracking_enabled": True,
                    "completed_deliveries": done,
                    "rating": Decimal(str(rating)),
                },
            )
            vols.append(v)

        # Donations
        if not FoodDonation.objects.exists():
            d1 = FoodDonation.objects.create(
                donor=donors[0],
                food_name="Vegetable Biryani & Raita",
                description="Freshly prepared surplus lunch packets packed hygienically in food-grade boxes.",
                food_category="vegetarian",
                quantity_packets=50,
                unit_label="packets",
                prepared_at=now - timedelta(hours=1),
                safe_until=now + timedelta(hours=4),
                pickup_address=donors[0].address,
                city="Bhubaneswar",
                pincode="751007",
                latitude=donors[0].latitude,
                longitude=donors[0].longitude,
                maps_link=donors[0].maps_link,
                status="available",
            )
            run_ai_ngo_matching(d1)

            d2 = FoodDonation.objects.create(
                donor=donors[1],
                food_name="Dal Tadka, Jeera Rice & Roti",
                description="Excess banquet dinner food sealed in insulated stainless containers.",
                food_category="vegetarian",
                quantity_packets=65,
                unit_label="meals",
                prepared_at=now - timedelta(hours=1, minutes=30),
                safe_until=now + timedelta(minutes=95),  # Triggers Smart Expiry Alert (<2h)
                pickup_address=donors[1].address,
                city="Bhubaneswar",
                pincode="751013",
                latitude=donors[1].latitude,
                longitude=donors[1].longitude,
                maps_link=donors[1].maps_link,
                status="available",
            )
            run_ai_ngo_matching(d2)

            d3 = FoodDonation.objects.create(
                donor=donors[0],
                food_name="Fresh Bakery Bread & Buns",
                description="Evening surplus bakery packets, sealed and ready for distribution.",
                food_category="bakery",
                quantity_packets=40,
                unit_label="packets",
                prepared_at=now - timedelta(hours=5),
                safe_until=now - timedelta(minutes=30),
                pickup_address=donors[0].address,
                city="Bhubaneswar",
                pincode="751007",
                latitude=donors[0].latitude,
                longitude=donors[0].longitude,
                status="delivered",
            )
            req3 = FoodRequest.objects.create(
                donation=d3,
                ngo=ngos[0],
                requested_quantity=40,
                delivery_address=ngos[0].address,
                delivery_latitude=ngos[0].latitude,
                delivery_longitude=ngos[0].longitude,
                status="completed",
            )
            deliv3 = Delivery.objects.create(
                donation=d3,
                request=req3,
                ngo=ngos[0],
                volunteer=vols[0],
                pickup_address=d3.pickup_address,
                pickup_latitude=d3.latitude,
                pickup_longitude=d3.longitude,
                delivery_address=ngos[0].address,
                delivery_latitude=ngos[0].latitude,
                delivery_longitude=ngos[0].longitude,
                delivery_maps_link=ngos[0].maps_link,
                distance_to_pickup_km=Decimal("0.60"),
                pickup_to_drop_km=Decimal("1.90"),
                estimated_minutes=9,
                assignment_method="ai_auto",
                assignment_reason="Nearest available volunteer (0.6 km away, ~9 min via bike).",
                status="delivered",
                assigned_at=now - timedelta(hours=4),
                picked_up_at=now - timedelta(hours=3, minutes=40),
                delivered_at=now - timedelta(hours=3, minutes=10),
            )
            Feedback.objects.create(
                user=ngos[0].user,
                delivery=deliv3,
                feedback_type="rating",
                rating=5,
                comment="Food arrived warm and right on time. Excellent volunteer coordination!",
            )
            create_notification(
                donors[0].user,
                "Welcome to FoodRescue",
                "Post surplus food anytime to see AI-ranked NGO matches immediately.",
                notification_type="system",
            )
            create_notification(
                ngos[0].user,
                "Expiry Alert Active",
                "Dal Tadka, Jeera Rice & Roti at Kalinga Grand Hotel expires in ~95 minutes.",
                notification_type="expiry_alert",
                related_entity_id=d2.id,
            )

        self.stdout.write(self.style.SUCCESS("FoodRescue demo data seeded successfully!"))
        self.stdout.write("Demo logins:")
        self.stdout.write("  Admin:     admin / admin123")
        self.stdout.write("  Donor:     donor1 / donor123")
        self.stdout.write("  NGO:       ngo1 / ngo123")
        self.stdout.write("  Volunteer: volunteer1 / vol123")

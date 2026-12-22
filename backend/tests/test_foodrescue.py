from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Delivery, FoodDonation, Volunteer


class FoodRescueWorkflowTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        # Register donor, NGO, and two volunteers (one near, one far)
        self.donor_res = self.client.post(
            "/api/auth/register/",
            {
                "username": "testdonor",
                "email": "testdonor@example.com",
                "password": "password123",
                "full_name": "Test Donor",
                "role": "donor",
                "organization_name": "Test Kitchen",
                "latitude": "20.296100",
                "longitude": "85.843500",
            },
            format="json",
        )
        self.assertEqual(self.donor_res.status_code, 201)
        self.donor_token = self.donor_res.data["access"]

        self.ngo_res = self.client.post(
            "/api/auth/register/",
            {
                "username": "testngo",
                "email": "testngo@example.com",
                "password": "password123",
                "full_name": "Test NGO",
                "role": "ngo",
                "organization_name": "Test Shelter",
                "required_quantity": 50,
                "latitude": "20.290000",
                "longitude": "85.833000",
            },
            format="json",
        )
        self.assertEqual(self.ngo_res.status_code, 201)
        self.ngo_id = self.ngo_res.data["user"]["ngo_profile"]["id"]

        self.vol_near_res = self.client.post(
            "/api/auth/register/",
            {
                "username": "volnear",
                "email": "volnear@example.com",
                "password": "password123",
                "full_name": "Near Volunteer",
                "role": "volunteer",
                "latitude": "20.296500",
                "longitude": "85.844000",
            },
            format="json",
        )
        self.vol_near_token = self.vol_near_res.data["access"]
        self.vol_near_id = self.vol_near_res.data["user"]["volunteer_profile"]["id"]

        self.client.post(
            "/api/auth/register/",
            {
                "username": "volfar",
                "email": "volfar@example.com",
                "password": "password123",
                "full_name": "Far Volunteer",
                "role": "volunteer",
                "latitude": "20.360000",
                "longitude": "85.890000",
            },
            format="json",
        )

    def test_end_to_end_ai_match_and_auto_volunteer_assignment(self):
        # 1. Donor posts donation -> triggers AI NGO matching
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.donor_token}")
        create_res = self.client.post(
            "/api/donations/",
            {
                "food_name": "Test Veg Biryani",
                "food_category": "vegetarian",
                "quantity_packets": 50,
                "safe_until": (timezone.now() + timedelta(hours=3)).isoformat(),
                "pickup_address": "Saheed Nagar, Bhubaneswar",
                "latitude": "20.296100",
                "longitude": "85.843500",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, 201)
        donation_id = create_res.data["donation"]["id"]
        self.assertTrue(create_res.data["ai_matching"]["is_safe_for_matching"])
        self.assertGreaterEqual(len(create_res.data["ai_matching"]["matches"]), 1)

        # 2. Donor selects recommended NGO -> Option A auto-assigns nearest volunteer
        assign_res = self.client.post(
            f"/api/donations/{donation_id}/assign-ngo/",
            {"ngo_id": self.ngo_id},
            format="json",
        )
        self.assertEqual(assign_res.status_code, 200)
        delivery_data = assign_res.data["delivery"]
        self.assertEqual(delivery_data["status"], "assigned")
        self.assertEqual(delivery_data["volunteer"], self.vol_near_id)

        # Near volunteer must now be marked busy
        self.assertEqual(Volunteer.objects.get(id=self.vol_near_id).availability_status, "busy")

        # 3. Assigned volunteer pushes live GPS update & completes delivery
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.vol_near_token}")
        loc_res = self.client.post(
            "/api/volunteer/location/",
            {"latitude": "20.293000", "longitude": "85.839000"},
            format="json",
        )
        self.assertEqual(loc_res.status_code, 200)

        done_res = self.client.patch(
            f"/api/deliveries/{delivery_data['id']}/status/",
            {"status": "delivered"},
            format="json",
        )
        self.assertEqual(done_res.status_code, 200)
        self.assertEqual(done_res.data["status"], "delivered")

        # Volunteer becomes available again, donation marked delivered
        self.assertEqual(Volunteer.objects.get(id=self.vol_near_id).availability_status, "available")
        self.assertEqual(FoodDonation.objects.get(id=donation_id).status, "delivered")
        self.assertEqual(Delivery.objects.get(id=delivery_data["id"]).status, "delivered")

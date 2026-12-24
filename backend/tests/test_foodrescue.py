from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Delivery, Donor, FoodDonation, NGO, User, Volunteer


class FoodRescueWorkflowTest(TestCase):
    def _register_verify_and_login(self, payload):
        from django.core import mail
        from urllib.parse import parse_qs, urlparse

        mail.outbox.clear()
        reg_res = self.client.post("/api/auth/register/", payload, format="json")
        self.assertEqual(reg_res.status_code, 201)
        self.assertTrue(reg_res.data["requires_email_verification"])
        self.assertEqual(len(mail.outbox), 1)

        verify_url = next(
            line.strip() for line in mail.outbox[0].body.splitlines() if "verify-email?" in line
        )
        params = parse_qs(urlparse(verify_url).query)
        verify_res = self.client.post(
            "/api/auth/verify-email/",
            {"uid": params["uid"][0], "token": params["token"][0]},
            format="json",
        )
        self.assertEqual(verify_res.status_code, 200)

        login_res = self.client.post(
            "/api/auth/login/",
            {"email": payload["email"], "password": payload["password"]},
            format="json",
        )
        self.assertEqual(login_res.status_code, 200)
        return login_res

    def setUp(self):
        self.client = APIClient()
        # Register, verify email, and log in donor, NGO, and two volunteers (one near, one far)
        self.donor_res = self._register_verify_and_login(
            {
                "username": "testdonor",
                "email": "testdonor@example.com",
                "password": "password123",
                "full_name": "Test Donor",
                "role": "donor",
                "organization_name": "Test Kitchen",
                "latitude": "20.296100",
                "longitude": "85.843500",
            }
        )
        self.donor_token = self.donor_res.data["access"]

        self.ngo_res = self._register_verify_and_login(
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
            }
        )
        self.ngo_id = self.ngo_res.data["user"]["ngo_profile"]["id"]

        self.vol_near_res = self._register_verify_and_login(
            {
                "username": "volnear",
                "email": "volnear@example.com",
                "password": "password123",
                "full_name": "Near Volunteer",
                "role": "volunteer",
                "latitude": "20.296500",
                "longitude": "85.844000",
            }
        )
        self.vol_near_token = self.vol_near_res.data["access"]
        self.vol_near_id = self.vol_near_res.data["user"]["volunteer_profile"]["id"]

        self._register_verify_and_login(
            {
                "username": "volfar",
                "email": "volfar@example.com",
                "password": "password123",
                "full_name": "Far Volunteer",
                "role": "volunteer",
                "latitude": "20.360000",
                "longitude": "85.890000",
            }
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


class AdminUserUpdateTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username="admin",
            email="admin@example.com",
            password="password123",
            full_name="Admin",
            role="admin",
        )
        self.ngo_user = User.objects.create_user(
            username="ngo",
            email="ngo@example.com",
            password="password123",
            full_name="Original NGO",
            role="ngo",
        )
        self.ngo = NGO.objects.create(
            user=self.ngo_user,
            organization_name="Original Organization",
            address="Old address",
        )
        self.donor_user = User.objects.create_user(
            username="donor",
            email="donor@example.com",
            password="password123",
            full_name="Original Donor",
            role="donor",
        )
        self.donor = Donor.objects.create(
            user=self.donor_user,
            organization_name="Original Donor Organization",
            address="Donor address",
        )
        self.volunteer_user = User.objects.create_user(
            username="volunteer",
            email="volunteer@example.com",
            password="password123",
            full_name="Original Volunteer",
            role="volunteer",
        )
        self.volunteer = Volunteer.objects.create(user=self.volunteer_user)

    def test_admin_can_update_account_and_ngo_profile(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{self.ngo_user.id}/",
            {
                "full_name": "Updated NGO",
                "phone": "1234567890",
                "organization_name": "Updated Organization",
                "required_quantity": 75,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.ngo_user.refresh_from_db()
        self.ngo.refresh_from_db()
        self.assertEqual(self.ngo_user.full_name, "Updated NGO")
        self.assertEqual(self.ngo_user.phone, "1234567890")
        self.assertEqual(self.ngo.organization_name, "Updated Organization")
        self.assertEqual(self.ngo.required_quantity, 75)
        self.assertEqual(response.data["ngo_profile"]["required_quantity"], 75)

    def test_admin_cannot_update_fields_from_another_role(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{self.ngo_user.id}/",
            {"vehicle_number": "ABC-123"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.ngo.refresh_from_db()
        self.assertEqual(self.ngo.organization_name, "Original Organization")

    def test_admin_can_update_donor_profile(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{self.donor_user.id}/",
            {"donor_type": "hotel", "organization_name": "Updated Donor"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.donor.refresh_from_db()
        self.assertEqual(self.donor.donor_type, "hotel")
        self.assertEqual(self.donor.organization_name, "Updated Donor")

    def test_admin_can_update_volunteer_profile(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/admin/users/{self.volunteer_user.id}/",
            {"vehicle_type": "van", "availability_status": "offline"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.volunteer.refresh_from_db()
        self.assertEqual(self.volunteer.vehicle_type, "van")
        self.assertEqual(self.volunteer.availability_status, "offline")

    def test_non_admin_cannot_update_users(self):
        self.client.force_authenticate(self.ngo_user)

        response = self.client.patch(
            f"/api/admin/users/{self.ngo_user.id}/",
            {"full_name": "Unauthorized"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_admin_can_delete_donor_ngo_and_volunteer(self):
        self.client.force_authenticate(self.admin)

        for target_user, profile_model, profile_obj in (
            (self.donor_user, Donor, self.donor),
            (self.ngo_user, NGO, self.ngo),
            (self.volunteer_user, Volunteer, self.volunteer),
        ):
            res = self.client.delete(f"/api/admin/users/{target_user.id}/")
            self.assertEqual(res.status_code, 200)
            self.assertFalse(User.objects.filter(id=target_user.id).exists())
            self.assertFalse(profile_model.objects.filter(id=profile_obj.id).exists())

    def test_admin_cannot_delete_admin_account(self):
        self.client.force_authenticate(self.admin)
        res = self.client.delete(f"/api/admin/users/{self.admin.id}/")
        self.assertEqual(res.status_code, 400)
        self.assertTrue(User.objects.filter(id=self.admin.id).exists())

    def test_non_admin_cannot_delete_users(self):
        self.client.force_authenticate(self.donor_user)
        res = self.client.delete(f"/api/admin/users/{self.ngo_user.id}/")
        self.assertEqual(res.status_code, 403)
        self.assertTrue(User.objects.filter(id=self.ngo_user.id).exists())


class EmailAndUsernameLoginTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="logindonor",
            email="LoginDonor@example.com",
            password="password123",
            full_name="Login Donor",
            role="donor",
        )

    def test_login_with_username(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": "logindonor", "password": "password123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["id"], self.user.id)

    def test_login_with_email_in_username_field_case_insensitive(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": "logindonor@example.com", "password": "password123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["id"], self.user.id)

    def test_login_with_email_field(self):
        response = self.client.post(
            "/api/auth/login/",
            {"email": "logindonor@example.com", "password": "password123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["id"], self.user.id)

    def test_login_with_wrong_password_fails(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": "logindonor@example.com", "password": "wrongpassword"},
            format="json",
        )
        self.assertEqual(response.status_code, 401)


class PasswordResetFlowTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="resetdonor",
            email="resetdonor@example.com",
            password="oldpassword123",
            full_name="Reset Donor",
            role="donor",
        )

    def test_forgot_and_reset_password_end_to_end(self):
        from django.core import mail
        from urllib.parse import parse_qs, urlparse

        res = self.client.post(
            "/api/auth/forgot-password/",
            {"email": "RESETDONOR@example.com"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["resetdonor@example.com"])

        # Extract uid & token from the emailed reset URL
        body = mail.outbox[0].body
        reset_url = next(line.strip() for line in body.splitlines() if "reset-password?" in line)
        params = parse_qs(urlparse(reset_url).query)
        uid = params["uid"][0]
        token = params["token"][0]

        reset_res = self.client.post(
            "/api/auth/reset-password/",
            {"uid": uid, "token": token, "new_password": "newpassword123"},
            format="json",
        )
        self.assertEqual(reset_res.status_code, 200)

        # Old password no longer works, new password works
        old_login = self.client.post(
            "/api/auth/login/",
            {"email": "resetdonor@example.com", "password": "oldpassword123"},
            format="json",
        )
        self.assertEqual(old_login.status_code, 401)

        new_login = self.client.post(
            "/api/auth/login/",
            {"email": "resetdonor@example.com", "password": "newpassword123"},
            format="json",
        )
        self.assertEqual(new_login.status_code, 200)

        # Reusing the same token must fail
        reuse_res = self.client.post(
            "/api/auth/reset-password/",
            {"uid": uid, "token": token, "new_password": "anotherpassword123"},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, 400)

    def test_forgot_password_unknown_email_does_not_leak_or_send(self):
        from django.core import mail

        res = self.client.post(
            "/api/auth/forgot-password/",
            {"email": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

    def test_reset_password_invalid_token_fails(self):
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode

        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        res = self.client.post(
            "/api/auth/reset-password/",
            {"uid": uid, "token": "invalid-token", "new_password": "newpassword123"},
            format="json",
        )
        self.assertEqual(res.status_code, 400)


class EmailVerificationFlowTest(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_register_requires_email_verification_before_login(self):
        from django.core import mail
        from urllib.parse import parse_qs, urlparse

        reg_res = self.client.post(
            "/api/auth/register/",
            {
                "username": "verifyuser",
                "email": "VerifyUser@example.com",
                "password": "password123",
                "full_name": "Verify User",
                "role": "donor",
                "organization_name": "Verify Kitchen",
            },
            format="json",
        )
        self.assertEqual(reg_res.status_code, 201)
        self.assertTrue(reg_res.data["requires_email_verification"])
        self.assertNotIn("access", reg_res.data)
        self.assertEqual(len(mail.outbox), 1)

        # Login before email verification must be blocked with 403
        blocked_login = self.client.post(
            "/api/auth/login/",
            {"email": "verifyuser@example.com", "password": "password123"},
            format="json",
        )
        self.assertEqual(blocked_login.status_code, 403)
        self.assertEqual(blocked_login.data["code"], "email_not_verified")

        # Resend verification sends a new email
        resend_res = self.client.post(
            "/api/auth/resend-verification/",
            {"email": "verifyuser@example.com"},
            format="json",
        )
        self.assertEqual(resend_res.status_code, 200)
        self.assertEqual(len(mail.outbox), 2)

        # Verify using the emailed link
        verify_url = next(
            line.strip() for line in mail.outbox[1].body.splitlines() if "verify-email?" in line
        )
        params = parse_qs(urlparse(verify_url).query)
        verify_res = self.client.post(
            "/api/auth/verify-email/",
            {"uid": params["uid"][0], "token": params["token"][0]},
            format="json",
        )
        self.assertEqual(verify_res.status_code, 200)

        # Login now succeeds
        ok_login = self.client.post(
            "/api/auth/login/",
            {"email": "verifyuser@example.com", "password": "password123"},
            format="json",
        )
        self.assertEqual(ok_login.status_code, 200)
        self.assertTrue(ok_login.data["user"]["is_email_verified"])

    def test_verify_email_rejects_invalid_token(self):
        user = User.objects.create_user(
            username="unverifieduser",
            email="unverified@example.com",
            password="password123",
            full_name="Unverified",
            role="ngo",
            is_email_verified=False,
        )
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        res = self.client.post(
            "/api/auth/verify-email/",
            {"uid": uid, "token": "bad-token"},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        user.refresh_from_db()
        self.assertFalse(user.is_email_verified)

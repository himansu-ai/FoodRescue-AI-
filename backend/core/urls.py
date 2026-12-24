from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from . import views

urlpatterns = [
    path("health/", views.health_check),
    path("public/overview/", views.public_overview),
    # Auth
    path("auth/register/", views.register_view),
    path("auth/verify-email/", views.verify_email_view),
    path("auth/resend-verification/", views.resend_verification_view),
    path("auth/login/", views.LoginView.as_view()),
    path("auth/forgot-password/", views.forgot_password_view),
    path("auth/reset-password/", views.reset_password_view),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/me/", views.me_view),
    # Donations & AI Matching
    path("donations/", views.donations_view),
    path("donations/expiring-soon/", views.expiring_soon_view),
    path("donations/<int:pk>/", views.donation_detail_view),
    path("donations/<int:pk>/matches/", views.donation_matches_view),
    path("donations/<int:pk>/assign-ngo/", views.assign_ngo_directly),
    path("donations/<int:pk>/request/", views.create_food_request),
    # Requests
    path("requests/", views.requests_list_view),
    path("requests/<int:pk>/accept/", views.accept_request_view),
    path("requests/<int:pk>/reject/", views.reject_request_view),
    # NGO
    path("ngo/recommendations/", views.ngo_recommendations_view),
    path("ngo/location/", views.ngo_location_update),
    # Volunteer & Live GPS
    path("volunteer/status/", views.volunteer_status_view),
    path("volunteer/location/", views.volunteer_location_update),
    # Deliveries
    path("deliveries/", views.deliveries_list_view),
    path("deliveries/<int:pk>/", views.delivery_detail_view),
    path("deliveries/<int:pk>/status/", views.delivery_status_update),
    path("deliveries/<int:pk>/retry-assign/", views.retry_delivery_assign),
    # Notifications & Feedback
    path("notifications/", views.notifications_view),
    path("notifications/mark-read/", views.notifications_mark_read),
    path("feedback/", views.feedback_view),
    path("feedback/<int:pk>/resolve/", views.feedback_resolve_view),
    # Admin
    path("admin/analytics/", views.admin_analytics_view),
    path("admin/users/", views.admin_users_view),
    path("admin/users/<int:pk>/", views.admin_update_user_view),
    path("admin/users/<int:pk>/verify/", views.admin_verify_user_view),
]

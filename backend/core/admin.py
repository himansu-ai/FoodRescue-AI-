from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import (
    Delivery,
    Donor,
    Feedback,
    FoodDonation,
    FoodMatch,
    FoodRequest,
    NGO,
    Notification,
    User,
    Volunteer,
    VolunteerLocation,
)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "full_name", "role", "is_verified", "is_active")
    list_filter = ("role", "is_verified", "is_active")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("FoodRescue Profile", {"fields": ("full_name", "phone", "role", "is_verified")}),
    )


admin.site.register(Donor)
admin.site.register(NGO)
admin.site.register(Volunteer)
admin.site.register(FoodDonation)
admin.site.register(FoodRequest)
admin.site.register(FoodMatch)
admin.site.register(Delivery)
admin.site.register(VolunteerLocation)
admin.site.register(Notification)
admin.site.register(Feedback)

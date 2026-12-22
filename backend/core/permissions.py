from rest_framework.permissions import BasePermission


class IsRole(BasePermission):
    allowed_roles = ()

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in self.allowed_roles
        )


class IsDonor(IsRole):
    allowed_roles = ("donor", "admin")


class IsNGO(IsRole):
    allowed_roles = ("ngo", "admin")


class IsVolunteer(IsRole):
    allowed_roles = ("volunteer", "admin")


class IsAdminUserRole(IsRole):
    allowed_roles = ("admin",)

import json
from urllib.parse import parse_qs
from channels.generic.websocket import AsyncWebsocketConsumer

class AttendanceConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        # We assume the user is authenticated via middleware
        self.user = self.scope["user"]
        
        if self.user.is_anonymous:
            await self.close()
            return

        self.groups_joined = set()

        # 1. Join student personal channel
        self.student_group = f"student_{self.user.id}"
        await self.channel_layer.group_add(
            self.student_group,
            self.channel_name
        )
        self.groups_joined.add(self.student_group)

        # 2. Check if query string includes a session_id to subscribe to live dashboard
        query_string = self.scope.get("query_string", b"").decode("utf-8")
        params = parse_qs(query_string)
        session_id = params.get("session_id", [None])[0]
        if session_id:
            dashboard_group = f"dashboard_{session_id}"
            await self.channel_layer.group_add(
                dashboard_group,
                self.channel_name
            )
            self.groups_joined.add(dashboard_group)

        await self.accept()

    async def disconnect(self, close_code):
        for group in getattr(self, 'groups_joined', []):
            await self.channel_layer.group_discard(
                group,
                self.channel_name
            )

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
            action = data.get("action")
            session_id = data.get("session_id")

            if action == "join_dashboard" and session_id:
                dashboard_group = f"dashboard_{session_id}"
                await self.channel_layer.group_add(
                    dashboard_group,
                    self.channel_name
                )
                self.groups_joined.add(dashboard_group)
                await self.send(text_data=json.dumps({
                    "type": "SUBSCRIPTION_CONFIRMED",
                    "session_id": session_id
                }))
        except Exception:
            pass

    async def biometric_unlock(self, event):
        await self.send(text_data=json.dumps({
            "type": "BIOMETRIC_UNLOCK",
            "session_id": event["session_id"],
            "message": event.get("message", "Please verify biometrics.")
        }))

    async def attendance_update(self, event):
        await self.send(text_data=json.dumps({
            "type": "ATTENDANCE_UPDATE",
            "event": event.get("event", "UPDATED"),
            "data": event.get("data", {})
        }))

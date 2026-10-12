import os
import django
import datetime
import random

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'attendance_system.settings')
django.setup()

from django.utils import timezone
from api.models import (
    Tenant, Course, Unit, User, LectureSession, AttendanceRecord, SecurityIncident
)

def run_seed():
    print("--- Seeding Comprehensive Mock Data ---")

    # 1. Tenants
    tenants_data = [
        {"name": "University of Nairobi", "subdomain": "uon", "code": "UON"},
        {"name": "Strathmore University", "subdomain": "strath", "code": "STRATH"},
        {"name": "Acme Global Enterprise", "subdomain": "acme", "code": "ACME"},
    ]
    tenants = {}
    for td in tenants_data:
        t, created = Tenant.objects.get_or_create(
            name=td["name"],
            defaults={"subdomain": td["subdomain"], "code": td["code"], "is_active": True}
        )
        tenants[td["code"]] = t
        print(f"Tenant: {t.name} (Subdomain: {t.subdomain})")

    # Root tenant admins
    tenant_admins = [
        ("uon_admin", "admin@uon.ac.ke", "UoN Registrar"),
        ("strath_admin", "dean@strath.ac.ke", "Strathmore Dean"),
        ("acme_admin", "hr@acme.com", "Acme HR Director")
    ]
    for uname, email, fname in tenant_admins:
        if not User.objects.filter(username=uname).exists():
            u = User.objects.create_user(
                username=uname,
                email=email,
                password="password123",
                first_name=fname,
                role="ADMIN",
                is_staff=True
            )
            print(f"Created Tenant Admin: {uname}")

    # Ensure system superuser exists
    admin_user = User.objects.filter(username="admin").first()
    if admin_user:
        admin_user.is_superuser = True
        admin_user.is_staff = True
        admin_user.role = "ADMIN"
        admin_user.save()
        print("Updated primary admin to superuser.")

    # 2. Courses & Units
    courses_dict = {}
    courses_spec = [
        ("BSc Computer Science", 4, [
            ("ICS 2201", "Data Structures & Algorithms", 2),
            ("ICS 2202", "Operating Systems & Concurrency", 2),
            ("ICS 1101", "Introduction to Computer Systems", 1),
        ]),
        ("BSc Software Engineering", 4, [
            ("SE 3101", "Software Architecture & Microservices", 3),
            ("SE 4101", "Cloud DevOps & Distributed Systems", 4),
        ]),
        ("BSc Information Technology", 3, [
            ("BIT 2101", "Relational Database Management", 2),
            ("BIT 3102", "Enterprise Network Security", 3),
        ]),
    ]

    all_units = []
    for cname, years, units_list in courses_spec:
        course, _ = Course.objects.get_or_create(name=cname, defaults={"years": years})
        courses_dict[cname] = course
        for ucode, uname, uyear in units_list:
            unit, _ = Unit.objects.get_or_create(
                code=ucode,
                defaults={"name": uname, "course": course, "year": uyear}
            )
            all_units.append(unit)
    print(f"Seeded {len(courses_dict)} courses and {len(all_units)} instructional units.")

    # 3. Lecturers
    lecturers_spec = [
        ("prof_x", "Charles", "Xavier", "cxavier@university.ac.ke", ["ICS 2201", "ICS 2202", "SE 3101"]),
        ("dr_smith", "Alan", "Smith", "asmith@university.ac.ke", ["ICS 1101", "BIT 2101"]),
        ("prof_adams", "Grace", "Adams", "gadams@university.ac.ke", ["SE 4101", "BIT 3102"]),
    ]
    lecturers = []
    for uname, fname, lname, email, u_codes in lecturers_spec:
        lec = User.objects.filter(username=uname).first()
        if not lec:
            lec = User.objects.create_user(
                username=uname,
                first_name=fname,
                last_name=lname,
                email=email,
                password="password123",
                role="LECTURER",
                is_staff=False
            )
        else:
            lec.role = "LECTURER"
            lec.save()
        
        # Assign units
        assigned = Unit.objects.filter(code__in=u_codes)
        lec.assigned_units.set(assigned)
        lecturers.append(lec)
        print(f"Lecturer configured: {lec.get_full_name()} ({lec.username}) with {assigned.count()} units.")

    # 4. Students
    cs_course = courses_dict["BSc Computer Science"]
    se_course = courses_dict["BSc Software Engineering"]
    it_course = courses_dict["BSc Information Technology"]

    students_spec = [
        ("logan", "James", "Howlett", "logan@xmen.org", cs_course, 2, "hw_uuid_a719bf31", "HIGH"),
        ("ST202401", "Alice", "Wanjiku", "alice.w@students.ac.ke", cs_course, 2, "hw_uuid_8812fa01", "HIGH"),
        ("ST202402", "Brian", "Otieno", "brian.o@students.ac.ke", cs_course, 2, "hw_uuid_7719cd22", "MEDIUM"),
        ("ST202403", "Catherine", "Mutua", "catherine.m@students.ac.ke", cs_course, 2, "hw_uuid_6619ee33", "LOW"),
        ("ST202404", "David", "Kiprop", "david.k@students.ac.ke", se_course, 3, "hw_uuid_5519aa44", "LOW"),
        ("ST202405", "Esther", "Njeri", "esther.n@students.ac.ke", se_course, 3, "hw_uuid_4419bb55", "HIGH"),
        ("ST202406", "Felix", "Ochieng", "felix.o@students.ac.ke", it_course, 2, "hw_uuid_3319cc66", "MEDIUM"),
        ("ST202407", "Gloria", "Chebet", "gloria.c@students.ac.ke", it_course, 2, None, "CRITICAL_LOW"),
        ("ST202408", "Hassan", "Mohammed", "hassan.m@students.ac.ke", cs_course, 1, "hw_uuid_2219dd77", "MEDIUM"),
        ("ST202409", "Irene", "Wambui", "irene.w@students.ac.ke", cs_course, 1, "hw_uuid_1119ee88", "HIGH"),
    ]

    students = []
    for uname, fname, lname, email, crs, yr, hw_id, profile_risk in students_spec:
        stu = User.objects.filter(username=uname).first()
        if not stu:
            stu = User.objects.create_user(
                username=uname,
                first_name=fname,
                last_name=lname,
                email=email,
                password="password123",
                role="STUDENT",
                course=crs,
                year=yr,
                primary_device_id=hw_id,
                is_first_login=False
            )
        else:
            stu.course = crs
            stu.year = yr
            stu.primary_device_id = hw_id
            stu.role = "STUDENT"
            stu.save()

        # Dynamically link assigned units for this student's program and year
        units_for_stu = Unit.objects.filter(course=crs, year=yr)
        if not units_for_stu.exists():
            units_for_stu = Unit.objects.filter(course=crs)
        stu.assigned_units.set(units_for_stu)

        students.append((stu, profile_risk))
    print(f"Configured {len(students)} cohort students with units and device hardware bindings.")

    # 5. Sessions over 7 days (Past 6 days + Today)
    now = timezone.now()
    venues = ["LT-1 Science Complex", "LT-2 Engineering Wing", "Computing Lab 3B", "Auditorium A"]

    # Clear old sessions to make telemetry clean and deterministic
    AttendanceRecord.objects.all().delete()
    SecurityIncident.objects.all().delete()
    LectureSession.objects.all().delete()

    sessions_created = []

    # Past 6 days
    for d_offset in range(6, 0, -1):
        day_date = (now - datetime.timedelta(days=d_offset)).date()
        # Create 2 sessions per past day
        for s_idx in range(2):
            unit = all_units[(d_offset + s_idx) % len(all_units)]
            lec = lecturers[(s_idx) % len(lecturers)]
            start_dt = timezone.datetime.combine(day_date, datetime.time(9 + s_idx * 3, 0), tzinfo=datetime.timezone.utc)
            end_dt = start_dt + datetime.timedelta(hours=1, minutes=45)

            sess = LectureSession.objects.create(
                lecturer=lec,
                course_code=unit.code,
                course_name=unit.name,
                venue=venues[(d_offset + s_idx) % len(venues)],
                is_active=False,
                start_time=start_dt,
                end_time=end_dt,
                latitude=-1.286389,
                longitude=36.817223
            )
            sessions_created.append(sess)

    # Today's sessions
    today_date = now.date()

    # 1. Completed session today (8am - 10am)
    comp_sess = LectureSession.objects.create(
        lecturer=lecturers[0],
        course_code="ICS 2201",
        course_name="Data Structures & Algorithms",
        venue="LT-1 Science Complex",
        is_active=False,
        start_time=timezone.datetime.combine(today_date, datetime.time(8, 0), tzinfo=datetime.timezone.utc),
        end_time=timezone.datetime.combine(today_date, datetime.time(10, 0), tzinfo=datetime.timezone.utc),
        latitude=-1.286389,
        longitude=36.817223
    )
    sessions_created.append(comp_sess)

    # 2. In-Progress active session 1 (started 30 mins ago)
    active_sess_1 = LectureSession.objects.create(
        lecturer=lecturers[1],
        course_code="ICS 2202",
        course_name="Operating Systems & Concurrency",
        venue="Computing Lab 3B",
        is_active=True,
        start_time=now - datetime.timedelta(minutes=35),
        end_time=None,
        latitude=-1.286389,
        longitude=36.817223
    )
    sessions_created.append(active_sess_1)

    # 3. In-Progress active session 2 (started 15 mins ago)
    active_sess_2 = LectureSession.objects.create(
        lecturer=lecturers[2],
        course_code="SE 3101",
        course_name="Software Architecture & Microservices",
        venue="LT-2 Engineering Wing",
        is_active=True,
        start_time=now - datetime.timedelta(minutes=18),
        end_time=None,
        latitude=-1.286389,
        longitude=36.817223
    )
    sessions_created.append(active_sess_2)

    print(f"Created {len(sessions_created)} total lecture sessions (including 2 currently IN PROGRESS).")

    # 6. Attendance Records
    # Sample base64 digital signature
    sample_sig = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

    verified_count = 0
    unverified_abandonment_count = 0

    for sess in sessions_created:
        cohort_students = [
            (stu, r_prof) for (stu, r_prof) in students
            if stu.assigned_units.filter(code=sess.course_code).exists()
            or (stu.course and stu.course.units.filter(code=sess.course_code).exists())
        ]
        if not cohort_students:
            cohort_students = students[:4]

        for stu, risk_profile in cohort_students:
            # Determine attendance likelihood based on risk tier
            if risk_profile == "HIGH":
                attended = random.random() < 0.94 # 94% attendance
            elif risk_profile == "MEDIUM":
                attended = random.random() < 0.78 # 78% attendance
            elif risk_profile == "LOW":
                attended = random.random() < 0.55 # 55% attendance (At Risk!)
            else: # CRITICAL_LOW
                attended = random.random() < 0.35 # 35% attendance (Severely At Risk!)

            if attended:
                # Modality split: 60% FACE, 35% FINGERPRINT, 5% NONE
                modality_choice = random.choices(["FACE", "FINGERPRINT", "NONE"], weights=[60, 35, 5])[0]
                dwell_minutes = random.randint(42, 60)

                rec = AttendanceRecord.objects.create(
                    student=stu,
                    session=sess,
                    lecturer_scanned=True,
                    biometric_verified=True,
                    verification_method=modality_choice,
                    signature_data=sample_sig if modality_choice in ["FACE", "FINGERPRINT"] else None,
                    total_duration=dwell_minutes
                )
                verified_count += 1
            else:
                # Occasionally log an unverified scan abandonment (scanned QR but skipped biometrics)
                if random.random() < 0.25:
                    rec = AttendanceRecord.objects.create(
                        student=stu,
                        session=sess,
                        lecturer_scanned=True,
                        biometric_verified=False,
                        verification_method="NONE",
                        total_duration=0
                    )
                    unverified_abandonment_count += 1

    print(f"Seeded {verified_count} verified attendance records and {unverified_abandonment_count} unverified scan abandonments.")

    # 7. Security Incidents
    incidents_spec = [
        ("DEVICE_MISMATCH", "HIGH", "Unrecognized physical handset detected for student ST202403 (Hardware ID mismatch against registered primary device).", students[3][0], sessions_created[-1]),
        ("UNVERIFIED_ABANDONMENT", "MEDIUM", "Attendee ST202404 scanned dynamic QR code at LT-1 but abandoned facial recognition verification after 3 minutes.", students[4][0], sessions_created[-2]),
        ("BIOMETRIC_FAILED", "HIGH", "Facial verification Euclidean distance threshold exceeded for ST202407 at Computing Lab 3B (confidence 0.42 < 0.60).", students[7][0], sessions_created[-2]),
        ("INVALID_TOKEN", "HIGH", "Cryptographic TOTP token verification rejected expired / replayed 60s dynamic QR nonce for ST202404.", students[4][0], sessions_created[-3]),
        ("DEVICE_MISMATCH", "HIGH", "Student ST202408 attempted check-in from secondary unregistered Android device without prior admin reset.", students[8][0], sessions_created[-1]),
        ("UNVERIFIED_ABANDONMENT", "MEDIUM", "Student ST202407 initiated scan session but timed out before WebAuthn fingerprint assertion.", students[7][0], sessions_created[2]),
    ]

    for itype, sev, desc, u, s in incidents_spec:
        SecurityIncident.objects.create(
            user=u,
            session=s,
            incident_type=itype,
            severity=sev,
            description=desc
        )
    print(f"Seeded {len(incidents_spec)} security incidents in audit feed.")

    print("\n[SUCCESS] MOCK DATA SEEDING COMPLETE!")
    print("--------------------------------------------------")
    print("Test Logins (all password: password123):")
    print("  * Superuser Platform Admin:  admin")
    print("  * UoN Campus Admin:          uon_admin")
    print("  * Strathmore Admin:          strath_admin")
    print("  * Acme Enterprise Admin:     acme_admin")
    print("  * Faculty Lecturer:          prof_x (also dr_smith, prof_adams)")
    print("  * High-Attendance Student:   logan, ST202401, ST202405")
    print("  * Academic Risk Students:    ST202403, ST202404, ST202407 (<75% threshold)")
    print("--------------------------------------------------")

if __name__ == "__main__":
    run_seed()

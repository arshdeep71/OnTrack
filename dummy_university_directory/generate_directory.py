#!/usr/bin/env python3
"""Generate deterministic dummy directory data for the OnTrack college project.

This creates reference data only. It never creates passwords or login accounts.
Run with: python generate_directory.py
"""

import csv
import json
import random
import re
from collections import Counter
from pathlib import Path


# Edit these values to change the generated directory size.
RANDOM_SEED = 20261126
BATCH_ADMIT_YEAR = 2022
FINAL_YEAR = 2026
STUDENTS_PER_SECTION = 70
TEACHERS_PER_DEPARTMENT = 6
HOD_CANDIDATES_PER_DEPARTMENT = 1
DEPARTMENTS = [
    {"code": "01", "short_name": "CSE", "name": "Computer Science and Engineering", "sections": ["A", "B", "C", "D"]},
    {"code": "02", "short_name": "ECE", "name": "Electronics and Communication Engineering", "sections": ["A", "B", "C"]},
    {"code": "03", "short_name": "ME", "name": "Mechanical Engineering", "sections": ["A", "B", "C"]},
    {"code": "04", "short_name": "CE", "name": "Civil Engineering", "sections": ["A", "B", "C"]},
    {"code": "05", "short_name": "EE", "name": "Electrical Engineering", "sections": ["A", "B", "C"]},
]
DEPARTMENT_COUNT = len(DEPARTMENTS)
SECTION_COUNTS = {department["short_name"]: len(department["sections"]) for department in DEPARTMENTS}

FIRST_NAMES = [
    "Aarav", "Aanya", "Aditi", "Akhil", "Amrita", "Ananya", "Aniket", "Arjun", "Arshdeep", "Avni",
    "Bhavna", "Charan", "Deepak", "Devika", "Dhruv", "Esha", "Gurpreet", "Harleen", "Ishaan", "Jaspreet",
    "Karan", "Kavya", "Kiran", "Lakshmi", "Manav", "Meera", "Mohan", "Navya", "Neha", "Nikhil",
    "Pallavi", "Pranav", "Priya", "Rahul", "Rohan", "Sanjay", "Simran", "Sneha", "Srinivas", "Tanvi",
    "Vikram", "Yash", "Zoya", "Abhinav", "Divya", "Farhan", "Ishita", "Karthik", "Nandini", "Varun",
]
SURNAMES = [
    "Sharma", "Singh", "Kaur", "Gill", "Sandhu", "Patel", "Verma", "Gupta", "Kapoor", "Malhotra",
    "Iyer", "Iyengar", "Reddy", "Nair", "Menon", "Rao", "Kulkarni", "Deshmukh", "Joshi", "Mehta",
    "Chopra", "Bhatia", "Chawla", "Kumar", "Mishra", "Das", "Banerjee", "Mukherjee", "Pillai", "Shetty",
    "Subramanian", "Krishnan", "Hegde", "Shah", "Saxena", "Tiwari", "Bose", "Chatterjee", "Pawar", "Jain",
]
TEACHER_DESIGNATIONS = ["Associate Professor", "Assistant Professor"]
STAFF_TITLES = ["Dr.", "Prof."]


def write_json(path, rows):
    path.write_text(json.dumps(rows, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def write_csv(path, rows):
    if not rows:
        path.write_text("", encoding="utf-8")
        return
    with path.open("w", newline="", encoding="utf-8-sig") as output:
        writer = csv.DictWriter(output, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def main():
    rng = random.Random(RANDOM_SEED)
    output_dir = Path(__file__).resolve().parent
    used_emails = set()
    used_phones = set()

    def make_email(name):
        clean_name = re.sub(r"^(Dr\.|Prof\.)\s*", "", name, flags=re.IGNORECASE)
        base = re.sub(r"[^a-z0-9]+", ".", clean_name.lower()).strip(".") or "member"
        candidate = f"{base}@demo.ontrack.test"
        suffix = 2
        while candidate in used_emails:
            candidate = f"{base}{suffix}@demo.ontrack.test"
            suffix += 1
        used_emails.add(candidate)
        return candidate

    def make_phone():
        while True:
            phone = str(rng.randint(9_000_000_000, 9_999_999_999))
            if phone not in used_phones:
                used_phones.add(phone)
                return phone

    def person_name(titled=False):
        name = f"{rng.choice(FIRST_NAMES)} {rng.choice(SURNAMES)}"
        return f"{rng.choice(STAFF_TITLES)} {name}" if titled else name

    admin_name = "University Administrator"
    admin = {"name": admin_name, "email": make_email("University Admin")}

    staff = []
    department_staff = {}
    employee_number = 1001
    for department in DEPARTMENTS:
        assigned = []
        for _ in range(HOD_CANDIDATES_PER_DEPARTMENT):
            name = person_name(titled=True)
            employee_id = f"EMP{employee_number}"
            employee_number += 1
            record = {
                "employee_id": employee_id,
                "name": name,
                "email": make_email(name),
                "phone": make_phone(),
                "department": department["short_name"],
                "designation": "Professor",
                "role_hint": "HOD",
                "status": "not_activated",
            }
            staff.append(record)
            department["hod_candidate_employee_id"] = employee_id
        for _ in range(TEACHERS_PER_DEPARTMENT):
            name = person_name(titled=True)
            employee_id = f"EMP{employee_number}"
            employee_number += 1
            record = {
                "employee_id": employee_id,
                "name": name,
                "email": make_email(name),
                "phone": make_phone(),
                "department": department["short_name"],
                "designation": rng.choice(TEACHER_DESIGNATIONS),
                "role_hint": "Teacher",
                "status": "not_activated",
            }
            staff.append(record)
            assigned.append(record)
        department_staff[department["short_name"]] = assigned

    departments = [
        {
            "code": department["code"],
            "short_name": department["short_name"],
            "name": department["name"],
            "hod_candidate_employee_id": department["hod_candidate_employee_id"],
        }
        for department in DEPARTMENTS
    ]

    sections = []
    students = []
    for department in DEPARTMENTS:
        teacher_pool = department_staff[department["short_name"]][:]
        rng.shuffle(teacher_pool)
        if len(teacher_pool) < len(department["sections"]):
            raise ValueError(f"{department['short_name']} needs one distinct teacher per section.")
        for section_index, section_letter in enumerate(department["sections"], start=1):
            section_id = f"{department['short_name']}-{section_letter}-{BATCH_ADMIT_YEAR}"
            section_teacher = teacher_pool[section_index - 1]
            sections.append({
                "section_id": section_id,
                "department": department["short_name"],
                "section": section_letter,
                "batch_admit_year": BATCH_ADMIT_YEAR,
                "final_year": FINAL_YEAR,
                "section_teacher_employee_id": section_teacher["employee_id"],
                "strength": STUDENTS_PER_SECTION,
            })
            for roll_no in range(1, STUDENTS_PER_SECTION + 1):
                name = person_name()
                registration = f"{BATCH_ADMIT_YEAR % 100:02d}{department['code']}{section_index:02d}{roll_no:04d}"
                students.append({
                    "reg_no": registration,
                    "roll_no": roll_no,
                    "name": name,
                    "email": make_email(name),
                    "phone": make_phone(),
                    "department": department["short_name"],
                    "section": section_letter,
                    "section_id": section_id,
                    "batch_admit_year": BATCH_ADMIT_YEAR,
                    "status": "not_activated",
                })

    # Verify the data before writing anything to disk.
    expected_sections = sum(SECTION_COUNTS.values())
    expected_students = expected_sections * STUDENTS_PER_SECTION
    all_emails = [admin["email"]] + [row["email"] for row in staff] + [row["email"] for row in students]
    registration_numbers = [row["reg_no"] for row in students]
    students_per_section = Counter(row["section_id"] for row in students)
    employee_ids = {row["employee_id"] for row in staff}
    section_teacher_ids = [row["section_teacher_employee_id"] for row in sections]
    staff_by_id = {row["employee_id"]: row for row in staff}

    assert len(DEPARTMENTS) == DEPARTMENT_COUNT
    assert len(departments) == DEPARTMENT_COUNT
    assert len(sections) == expected_sections == 16
    assert len(staff) == DEPARTMENT_COUNT * (HOD_CANDIDATES_PER_DEPARTMENT + TEACHERS_PER_DEPARTMENT)
    assert len(students) == expected_students
    assert len(registration_numbers) == len(set(registration_numbers))
    assert all(re.fullmatch(r"\d{10}", value) for value in registration_numbers)
    assert len(all_emails) == len(set(all_emails))
    assert all(email.endswith("@demo.ontrack.test") for email in all_emails)
    assert all(students_per_section[row["section_id"]] == STUDENTS_PER_SECTION for row in sections)
    assert len(section_teacher_ids) == len(set(section_teacher_ids))
    assert all(staff_by_id[teacher_id]["role_hint"] == "Teacher" for teacher_id in section_teacher_ids)
    assert all(staff_by_id[row["section_teacher_employee_id"]]["department"] == row["department"] for row in sections)
    assert all(row["roll_no"] in range(1, STUDENTS_PER_SECTION + 1) for row in students)
    assert all(row["designation"] == "Professor" for row in staff if row["role_hint"] == "HOD")

    for name, rows in (("departments", departments), ("staff", staff), ("sections", sections), ("students", students)):
        write_csv(output_dir / f"{name}.csv", rows)
        write_json(output_dir / f"{name}.json", rows)
    write_json(output_dir / "admin.json", admin)

    print("OnTrack dummy university directory generated successfully.")
    print(f"Departments: {len(departments)}")
    print(f"HOD candidates: {sum(row['role_hint'] == 'HOD' for row in staff)}")
    print(f"Teachers: {sum(row['role_hint'] == 'Teacher' for row in staff)}")
    print(f"Sections: {len(sections)} ({', '.join(f'{key}: {value}' for key, value in SECTION_COUNTS.items())})")
    print(f"Students: {len(students)} ({STUDENTS_PER_SECTION} per section)")
    print(f"Unique email addresses: {len(all_emails)}")
    print(f"Unique 10-digit registration numbers: {len(registration_numbers)}")
    print(f"Files written next to script: {output_dir}")


if __name__ == "__main__":
    main()

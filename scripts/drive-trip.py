"""Drive an existing Rider trip using its assigned seeded Driver, without creating a trip."""

import argparse
import json
from pathlib import Path
import time
import urllib.request
import uuid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trip_id", nargs="?", type=uuid.UUID, default=None)
    parser.add_argument("--rider", default="rider001")
    parser.add_argument("--speed", type=int, choices=[1, 5, 10, 20], default=20)
    parser.add_argument("--watch", action="store_true")
    args = parser.parse_args()
    settings = dict(
        line.split("=", 1)
        for line in (Path(__file__).resolve().parents[1] / ".env")
        .read_text(encoding="utf-8")
        .splitlines()
        if "=" in line and not line.startswith("#")
    )

    def call(path, token=None, body=None, method=None, key=None):
        headers = {"Content-Type": "application/json"}
        if key:
            headers["Idempotency-Key"] = str(key)
        if token:
            headers["Authorization"] = "Bearer " + token
        req = urllib.request.Request(
            "http://127.0.0.1:8080" + path,
            None if body is None else json.dumps(body).encode(),
            headers,
            method=method,
        )
        with urllib.request.urlopen(req, timeout=20) as response:
            raw = response.read()
            return json.loads(raw) if raw else None

    def login(name, key):
        return call("/auth/login", body={"username": name, "password": settings[key]})[
            "accessToken"
        ]

    def find_active_trip(rider_token):
        data = call("/trips", rider_token)
        items = data.get("items", []) if isinstance(data, dict) else (data or [])
        for item in items:
            if item.get("status") not in ("Paid", "Cancelled", "Failed"):
                return item["id"]
        return None

    def drive_one(trip_id, rider_token):
        path = "/trips/" + str(trip_id)
        deadline = time.monotonic() + 1800
        driver_id = None
        driver = None
        last = None
        print(f"Driving trip: {trip_id}", flush=True)
        while time.monotonic() < deadline:
            trip = call(path, rider_token)
            status = trip["status"]
            if status != last:
                print(status, flush=True)
                last = status
            if status in ("Paid", "Cancelled", "Failed"):
                return
            if status == "PaymentReview":
                raise RuntimeError(
                    "PaymentReview requires recovery; inspect payment before retrying"
                )
            if status in (
                "Requested",
                "AwaitingRiderConfirmation",
                "WalletHoldPending",
                "ReservingDriver",
            ):
                time.sleep(1)
                continue
            if trip["driverId"] != driver_id:
                driver_id = trip["driverId"]
                username = f"driver{int(driver_id.split('-')[-1]):04d}"
                driver = login(username, "DRIVER_PASSWORD")
                print("Assigned Driver: " + username, flush=True)
            action = None
            if status == "AwaitingDriverAcceptance":
                action = "driver-accept"
            elif status == "DriverAccepted":
                action = "en-route"
            elif status in ("EnRoute", "PickedUp"):
                simulation_path = "/simulations/" + driver_id
                simulation = call(simulation_path, driver)
                if (
                    simulation
                    and simulation["tripId"] == str(trip_id)
                    and simulation["stage"] == status
                ):
                    if simulation["speed"] != args.speed or simulation["paused"]:
                        call(
                            simulation_path,
                            driver,
                            {"speed": args.speed, "paused": False},
                            "PUT",
                            key=trip_id,
                        )
                    if simulation["arrived"]:
                        action = "pickup" if status == "EnRoute" else "dropoff"
            elif status == "PaymentPending" and trip["method"] == "Cod":
                history = call("/payments/history", driver)
                payment = next(
                    (p for p in history["items"] if p["id"] == str(trip_id)),
                    None,
                )
                if payment and payment["status"] == "Pending":
                    call(
                        "/payments/" + str(trip_id) + "/confirm-cash",
                        driver,
                        {"received": True},
                        key=trip_id,
                    )
            if action:
                call(
                    path + "/" + action,
                    driver,
                    {"expectedVersion": trip["version"]},
                    key=trip_id,
                )
            time.sleep(1)
        raise TimeoutError("Trip did not finish within 30 minutes")

    rider = login(args.rider, "RIDER_PASSWORD")
    if args.trip_id:
        drive_one(args.trip_id, rider)
        return

    print(f"Waiting for active trip of {args.rider}...", flush=True)
    while True:
        trip_id = find_active_trip(rider)
        if not trip_id:
            time.sleep(1.5)
            continue
        drive_one(trip_id, rider)
        if not args.watch:
            return
        print(f"Waiting for next trip of {args.rider}...", flush=True)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)

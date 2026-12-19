import unittest
from datetime import datetime, timezone, timedelta
from route_evidence import summarize_route_evidence


class RouteEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.route = {"geometry": {"type": "LineString", "coordinates": [[-89.38, 43.14], [-89.379, 43.14]]}}
        self.now = datetime(2026, 12, 19, 12, 0, tzinfo=timezone.utc)

    def test_nearby_accessibility_and_hazard_are_counted(self):
        accessibility = {"retrievedAt": self.now.isoformat(), "features": [
            {"longitude": -89.3795, "latitude": 43.14005, "type": "SurfaceProblem"}
        ]}
        hazards = {"retrievedAt": self.now.isoformat(), "features": [
            {"reportId": "h1", "longitude": -89.3795, "latitude": 43.14005,
             "type": "ICE", "severity": "HIGH", "status": "ACTIVE",
             "verificationStatus": "UNVERIFIED",
             "observedAt": (self.now - timedelta(hours=2)).isoformat()}
        ]}
        result = summarize_route_evidence(self.route, accessibility, hazards, self.now)
        self.assertEqual(result["accessibility"]["nearbyObservationCount"], 1)
        self.assertEqual(result["winterHazards"]["nearbyActiveReportCount"], 1)
        self.assertEqual(result["winterHazards"]["freshnessCounts"]["FRESH"], 1)
        self.assertIsNone(result["safetyScore"])
        self.assertIsNone(result["safetyVerdict"])

    def test_missing_sources_are_unavailable_not_zero_evidence(self):
        result = summarize_route_evidence(self.route, None, None, self.now)
        self.assertEqual(result["accessibility"]["status"], "UNAVAILABLE")
        self.assertEqual(result["winterHazards"]["status"], "UNAVAILABLE")
        self.assertFalse(result["coverage"]["bothSourcesAvailable"])

    def test_old_hazard_is_marked_stale(self):
        hazards = {"features": [{
            "reportId": "h2", "longitude": -89.3795, "latitude": 43.14005,
            "type": "ICE", "severity": "HIGH", "status": "ACTIVE",
            "observedAt": (self.now - timedelta(days=5)).isoformat()
        }]}
        result = summarize_route_evidence(self.route, {"features": []}, hazards, self.now)
        self.assertEqual(result["winterHazards"]["freshnessCounts"]["STALE"], 1)


if __name__ == "__main__":
    unittest.main()

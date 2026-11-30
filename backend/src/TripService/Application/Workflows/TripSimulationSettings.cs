namespace SwiftRide.Trips.Application;

public sealed record TripSimulationSettings(
    bool AutoAcceptDrivers = false,
    bool AutoDrive = false
);

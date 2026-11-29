package com.telekom.eventscape.venue;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RoomRepository extends JpaRepository<RoomEntity, String> {
    List<RoomEntity> findByVenueId(String venueId);
}

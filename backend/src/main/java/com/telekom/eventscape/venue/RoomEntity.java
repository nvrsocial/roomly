package com.telekom.eventscape.venue;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.Map;

@Entity
@Table(name = "rooms")
public class RoomEntity {
    @Id
    private String id;
    @Column(name = "venue_id", nullable = false)
    private String venueId;
    @Column(nullable = false)
    private String name;
    @Column(nullable = false)
    private String building;
    @Column(nullable = false)
    private String floor;
    private Integer capacity;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, String> directions;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getVenueId() { return venueId; }
    public void setVenueId(String venueId) { this.venueId = venueId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getBuilding() { return building; }
    public void setBuilding(String building) { this.building = building; }
    public String getFloor() { return floor; }
    public void setFloor(String floor) { this.floor = floor; }
    public Integer getCapacity() { return capacity; }
    public void setCapacity(Integer capacity) { this.capacity = capacity; }
    public Map<String, String> getDirections() { return directions; }
    public void setDirections(Map<String, String> directions) { this.directions = directions; }
}

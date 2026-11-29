package com.telekom.eventscape.session;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.Map;

@Entity
@Table(name = "sessions")
public class SessionEntity {
    @Id
    private String id;
    @Column(name = "event_id", nullable = false)
    private String eventId;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, String> title;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, String> description;
    @Column(nullable = false)
    private String track;
    @Column(name = "room_id")
    private String roomId;
    @Column(name = "start_time", nullable = false)
    private String startTime;
    @Column(name = "end_time", nullable = false)
    private String endTime;
    @Column(name = "original_start_time")
    private String originalStartTime;
    @Column(name = "original_end_time")
    private String originalEndTime;
    @Column(name = "delay_min", nullable = false)
    private int delayMin;
    @Column(nullable = false)
    private String status;
    @Column(name = "teams_url")
    private String teamsUrl;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public Map<String, String> getTitle() { return title; }
    public void setTitle(Map<String, String> title) { this.title = title; }
    public Map<String, String> getDescription() { return description; }
    public void setDescription(Map<String, String> description) { this.description = description; }
    public String getTrack() { return track; }
    public void setTrack(String track) { this.track = track; }
    public String getRoomId() { return roomId; }
    public void setRoomId(String roomId) { this.roomId = roomId; }
    public String getStartTime() { return startTime; }
    public void setStartTime(String startTime) { this.startTime = startTime; }
    public String getEndTime() { return endTime; }
    public void setEndTime(String endTime) { this.endTime = endTime; }
    public String getOriginalStartTime() { return originalStartTime; }
    public void setOriginalStartTime(String originalStartTime) { this.originalStartTime = originalStartTime; }
    public String getOriginalEndTime() { return originalEndTime; }
    public void setOriginalEndTime(String originalEndTime) { this.originalEndTime = originalEndTime; }
    public int getDelayMin() { return delayMin; }
    public void setDelayMin(int delayMin) { this.delayMin = delayMin; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getTeamsUrl() { return teamsUrl; }
    public void setTeamsUrl(String teamsUrl) { this.teamsUrl = teamsUrl; }
}

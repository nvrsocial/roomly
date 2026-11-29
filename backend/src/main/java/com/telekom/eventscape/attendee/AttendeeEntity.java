package com.telekom.eventscape.attendee;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "attendees")
public class AttendeeEntity {
    @Id
    private String id;
    @Column(name = "event_id", nullable = false)
    private String eventId;
    @Column(nullable = false)
    private String name;
    @Column(nullable = false)
    private String email;
    @Column(nullable = false)
    private String language;
    @Column(nullable = false)
    private String company;
    private String diet;
    @Column(nullable = false)
    private String status;
    @Column(nullable = false)
    private String source;
    @Column(name = "personal_token", nullable = false)
    private String personalToken;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getLanguage() { return language; }
    public void setLanguage(String language) { this.language = language; }
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = company; }
    public String getDiet() { return diet; }
    public void setDiet(String diet) { this.diet = diet; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getPersonalToken() { return personalToken; }
    public void setPersonalToken(String personalToken) { this.personalToken = personalToken; }
}

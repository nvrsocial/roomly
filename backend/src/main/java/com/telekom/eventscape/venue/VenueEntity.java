package com.telekom.eventscape.venue;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.Map;

@Entity
@Table(name = "venues")
public class VenueEntity {
    @Id
    private String id;
    @Column(nullable = false)
    private String name;
    @Column(nullable = false)
    private String address;
    @Column(nullable = false)
    private String city;
    @Column(name = "is_company_venue", nullable = false)
    private boolean companyVenue;
    @Column(name = "wifi_ssid")
    private String wifiSsid;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "wifi_note", columnDefinition = "jsonb", nullable = false)
    private Map<String, String> wifiNote;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "parking_note", columnDefinition = "jsonb", nullable = false)
    private Map<String, String> parkingNote;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public boolean isCompanyVenue() { return companyVenue; }
    public void setCompanyVenue(boolean companyVenue) { this.companyVenue = companyVenue; }
    public String getWifiSsid() { return wifiSsid; }
    public void setWifiSsid(String wifiSsid) { this.wifiSsid = wifiSsid; }
    public Map<String, String> getWifiNote() { return wifiNote; }
    public void setWifiNote(Map<String, String> wifiNote) { this.wifiNote = wifiNote; }
    public Map<String, String> getParkingNote() { return parkingNote; }
    public void setParkingNote(Map<String, String> parkingNote) { this.parkingNote = parkingNote; }
}

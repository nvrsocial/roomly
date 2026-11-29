package com.telekom.eventscape.ai;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "unanswered_questions")
public class UnansweredQuestionEntity {
    @Id
    private String id;
    @Column(name = "event_id", nullable = false)
    private String eventId;
    @Column(nullable = false)
    private String question;
    @Column(nullable = false)
    private String lang;
    @Column(name = "group_key", nullable = false)
    private String groupKey;
    @Column(name = "ask_count", nullable = false)
    private int askCount;
    @Column(nullable = false)
    private String status;
    private String answer;
    @Column(name = "answered_by")
    private String answeredBy;
    @Column(name = "added_to_knowledge", nullable = false)
    private boolean addedToKnowledge;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
    @Column(name = "answered_at")
    private Instant answeredAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public String getQuestion() { return question; }
    public void setQuestion(String question) { this.question = question; }
    public String getLang() { return lang; }
    public void setLang(String lang) { this.lang = lang; }
    public String getGroupKey() { return groupKey; }
    public void setGroupKey(String groupKey) { this.groupKey = groupKey; }
    public int getAskCount() { return askCount; }
    public void setAskCount(int askCount) { this.askCount = askCount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getAnswer() { return answer; }
    public void setAnswer(String answer) { this.answer = answer; }
    public String getAnsweredBy() { return answeredBy; }
    public void setAnsweredBy(String answeredBy) { this.answeredBy = answeredBy; }
    public boolean isAddedToKnowledge() { return addedToKnowledge; }
    public void setAddedToKnowledge(boolean addedToKnowledge) { this.addedToKnowledge = addedToKnowledge; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getAnsweredAt() { return answeredAt; }
    public void setAnsweredAt(Instant answeredAt) { this.answeredAt = answeredAt; }
}

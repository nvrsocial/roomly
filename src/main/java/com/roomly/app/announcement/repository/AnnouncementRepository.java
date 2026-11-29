package com.roomly.app.announcement.repository;

import com.roomly.app.announcement.entity.Announcement;
import com.roomly.app.announcement.enums.AnnouncementAudience;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AnnouncementRepository extends JpaRepository<Announcement, Long> {

    @EntityGraph(attributePaths = {"event", "author"})
    Page<Announcement> findByEventId(Long eventId, Pageable pageable);

    @EntityGraph(attributePaths = {"event", "author"})
    Page<Announcement> findByEventIdAndPublishedAtIsNotNullAndAudienceIn(Long eventId,
                                                                        Collection<AnnouncementAudience> audiences,
                                                                        Pageable pageable);

    @EntityGraph(attributePaths = {"event", "author"})
    Optional<Announcement> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"event", "author"})
    List<Announcement> findTop100ByPublishedAtIsNullAndPublishAtLessThanEqualOrderByPublishAtAsc(Instant now);
}

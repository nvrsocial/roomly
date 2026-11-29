package com.roomly.app.inbox.repository;

import com.roomly.app.event.enums.EventCategory;
import com.roomly.app.inbox.dto.CategoryCount;
import com.roomly.app.inbox.dto.RecipientStats;
import com.roomly.app.inbox.entity.InboxItem;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InboxItemRepository extends JpaRepository<InboxItem, Long>, JpaSpecificationExecutor<InboxItem> {

    @Override
    @EntityGraph(attributePaths = {"message", "message.event", "message.sender"})
    Page<InboxItem> findAll(Specification<InboxItem> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"message", "message.event", "message.sender"})
    Optional<InboxItem> findByIdAndRecipientId(Long id, Long recipientId);

    @Query("""
            select new com.roomly.app.inbox.dto.RecipientStats(i.message.id, count(i), count(i.readAt))
            from InboxItem i
            where i.message.id in :messageIds
            group by i.message.id
            """)
    List<RecipientStats> findRecipientStats(@Param("messageIds") Collection<Long> messageIds);

    @Query("""
            select new com.roomly.app.inbox.dto.CategoryCount(m.category, count(i))
            from InboxItem i join i.message m
            where i.recipient.id = :recipientId and i.readAt is null
            group by m.category
            """)
    List<CategoryCount> countUnreadByCategory(@Param("recipientId") Long recipientId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update InboxItem i set i.readAt = :readAt
            where i.recipient.id = :recipientId and i.readAt is null
            """)
    int markAllRead(@Param("recipientId") Long recipientId, @Param("readAt") Instant readAt);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update InboxItem i set i.readAt = :readAt
            where i.recipient.id = :recipientId and i.readAt is null
              and i.message.id in (select m.id from Message m where m.category = :category)
            """)
    int markAllReadByCategory(@Param("recipientId") Long recipientId,
                              @Param("category") EventCategory category,
                              @Param("readAt") Instant readAt);
}

package com.roomly.app.inbox.repository;

import com.roomly.app.inbox.entity.Message;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface MessageRepository extends JpaRepository<Message, Long>, JpaSpecificationExecutor<Message> {

    @Override
    @EntityGraph(attributePaths = {"event", "sender"})
    Page<Message> findAll(Specification<Message> spec, Pageable pageable);
}

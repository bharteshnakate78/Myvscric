
package mycric.repository;

import mycric.entity.Innings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface InningsRepository extends JpaRepository<Innings, Long> {

        List<Innings> findByMatch_IdOrderByInningsNumberAsc(Long matchId);

        Optional<Innings> findByMatch_IdAndInningsNumber(
                        Long matchId,
                        Integer inningsNumber);

        Optional<Innings> findTopByMatch_IdOrderByInningsNumberDesc(Long matchId);

        @Query("""
                            SELECT i FROM Innings i
                            WHERE i.match.id = :matchId
                            ORDER BY i.inningsNumber ASC
                        """)
        List<Innings> findAllForMatch(@Param("matchId") Long matchId);

        @Query("""
                            SELECT i FROM Innings i
                            WHERE i.match.id = :matchId
                            AND i.inningsNumber = :inningsNumber
                        """)
        Optional<Innings> findMatchInnings(
                        @Param("matchId") Long matchId,
                        @Param("inningsNumber") Integer inningsNumber);

        @Query("""
                            SELECT i FROM Innings i
                            WHERE i.match.id = :matchId
                            ORDER BY i.inningsNumber DESC
                        """)
        List<Innings> findLatestForMatch(@Param("matchId") Long matchId);

        boolean existsByMatch_IdAndInningsNumber(
                        Long matchId,
                        Integer inningsNumber);
}

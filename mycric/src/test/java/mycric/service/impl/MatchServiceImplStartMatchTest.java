package mycric.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import mycric.dto.StartMatchRequest;
import mycric.entity.Innings;
import mycric.entity.Match;
import mycric.entity.Team;
import mycric.repository.InningsRepository;
import mycric.repository.MatchBallRecordRepository;
import mycric.repository.MatchRepository;
import mycric.repository.PlayerRepository;
import mycric.repository.ScoreRepository;
import mycric.repository.TeamRepository;
import mycric.repository.TournamentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class MatchServiceImplStartMatchTest {

    private static final Long MATCH_ID = 29L;

    private MatchServiceImpl matchService;
    private MatchRepository matchRepository;
    private InningsRepository inningsRepository;
    private ScoreRepository scoreRepository;
    private Match match;
    private Team teamA;
    private Team teamB;

    @BeforeEach
    void setUp() {
        matchService = new MatchServiceImpl();
        matchRepository = org.mockito.Mockito.mock(MatchRepository.class);
        inningsRepository = org.mockito.Mockito.mock(InningsRepository.class);
        scoreRepository = org.mockito.Mockito.mock(ScoreRepository.class);

        ReflectionTestUtils.setField(matchService, "matchRepository", matchRepository);
        ReflectionTestUtils.setField(matchService, "inningsRepository", inningsRepository);
        ReflectionTestUtils.setField(matchService, "scoreRepository", scoreRepository);
        ReflectionTestUtils.setField(
                matchService,
                "teamRepository",
                org.mockito.Mockito.mock(TeamRepository.class));
        ReflectionTestUtils.setField(
                matchService,
                "tournamentRepository",
                org.mockito.Mockito.mock(TournamentRepository.class));
        ReflectionTestUtils.setField(
                matchService,
                "ballRecordRepository",
                org.mockito.Mockito.mock(MatchBallRecordRepository.class));
        ReflectionTestUtils.setField(
                matchService,
                "playerRepository",
                org.mockito.Mockito.mock(PlayerRepository.class));

        teamA = new Team();
        teamA.setId(11L);
        teamA.setTeamName("Team A");

        teamB = new Team();
        teamB.setId(22L);
        teamB.setTeamName("Team B");

        match = new Match();
        match.setId(MATCH_ID);
        match.setTeamA(teamA);
        match.setTeamB(teamB);

        when(matchRepository.findById(MATCH_ID)).thenReturn(Optional.of(match));
        when(matchRepository.save(match)).thenReturn(match);
        when(inningsRepository.findByMatch_IdAndInningsNumber(MATCH_ID, 1))
                .thenReturn(Optional.empty());
        when(inningsRepository.saveAndFlush(any(Innings.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(scoreRepository.findByMatchId(MATCH_ID)).thenReturn(Optional.empty());
    }

    @Test
    void startsWhenTossWinnerElectsToBat() {
        StartMatchRequest request = new StartMatchRequest();
        request.setTossWinnerTeamId(teamB.getId());
        request.setTossDecision("BAT");
        request.setToss("Team B won the toss and elected to bat first");

        matchService.startMatch(MATCH_ID, request);

        verify(inningsRepository).saveAndFlush(org.mockito.ArgumentMatchers.argThat(
                innings -> innings.getBattingTeam().getId().equals(teamB.getId())
                        && innings.getBowlingTeam().getId().equals(teamA.getId())
                        && innings.getStatus().equals("LIVE")));
        assertEquals(request.getToss(), match.getToss());
        assertEquals("LIVE", match.getStatus());
    }

    @Test
    void startsWhenTossWinnerElectsToBowl() {
        StartMatchRequest request = new StartMatchRequest();
        request.setTossWinnerTeamId(teamB.getId());
        request.setTossDecision("BOWL");

        matchService.startMatch(MATCH_ID, request);

        verify(inningsRepository).saveAndFlush(org.mockito.ArgumentMatchers.argThat(
                innings -> innings.getBattingTeam().getId().equals(teamA.getId())
                        && innings.getBowlingTeam().getId().equals(teamB.getId())
                        && innings.getStatus().equals("LIVE")));
    }

    @Test
    void rejectsTossWinnerNotAssignedToTheMatch() {
        StartMatchRequest request = new StartMatchRequest();
        request.setTossWinnerTeamId(999L);
        request.setTossDecision("BAT");

        assertThrows(
                IllegalArgumentException.class,
                () -> matchService.startMatch(MATCH_ID, request));
    }

    @Test
    void rejectsInvalidTossDecision() {
        StartMatchRequest request = new StartMatchRequest();
        request.setTossWinnerTeamId(teamA.getId());
        request.setTossDecision("WAIT");

        assertThrows(
                IllegalArgumentException.class,
                () -> matchService.startMatch(MATCH_ID, request));
    }
}

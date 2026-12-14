package mycric.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "match_ball_records")
public class MatchBallRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "match_id", nullable = false)
    private Long matchId;

    @Column(name = "innings_number", nullable = false)
    private Integer inningsNumber;

    @Column(name = "striker_name")
    private String strikerName;

    @Column(name = "non_striker_name")
    private String nonStrikerName;

    @Column(name = "bowler_name")
    private String bowlerName;

    @Column(name = "batting_team_id")
    private Long battingTeamId;

    @Column(name = "bowling_team_id")
    private Long bowlingTeamId;

    @Column(name = "batsman_runs", nullable = false)
    private Integer batsmanRuns = 0;

    @Column(name = "team_runs", nullable = false)
    private Integer teamRuns = 0;

    @Column(name = "ball_type")
    private String ballType;

    @Column(name = "legal_ball", nullable = false)
    private boolean legalBall = true;

    @Column(name = "description", length = 1000)
    private String description;

    @Column(nullable = false)
    private boolean wicket;

    @Column(name = "wicket_type")
    private String wicketType;
    
    @Column(name = "dismissed_batter")
    private String dismissedBatter;

    public String getDismissedBatter() {
        return dismissedBatter;
    }

    public void setDismissedBatter(String dismissedBatter) {
        this.dismissedBatter = dismissedBatter;
    }

    public MatchBallRecord() {
    }

    public Long getId() {
        return id;
    }

    public Long getMatchId() {
        return matchId;
    }

    public void setMatchId(Long value) {
        this.matchId = value;
    }

    public Integer getInningsNumber() {
        return inningsNumber;
    }

    public void setInningsNumber(Integer value) {
        this.inningsNumber = value;
    }

    public String getStrikerName() {
        return strikerName;
    }

    public void setStrikerName(String value) {
        this.strikerName = value;
    }

    public String getNonStrikerName() {
        return nonStrikerName;
    }

    public void setNonStrikerName(String value) {
        this.nonStrikerName = value;
    }

    public String getBowlerName() {
        return bowlerName;
    }

    public void setBowlerName(String value) {
        this.bowlerName = value;
    }

    public Long getBattingTeamId() {
        return battingTeamId;
    }

    public void setBattingTeamId(Long value) {
        this.battingTeamId = value;
    }

    public Long getBowlingTeamId() {
        return bowlingTeamId;
    }

    public void setBowlingTeamId(Long value) {
        this.bowlingTeamId = value;
    }

    public Integer getBatsmanRuns() {
        return batsmanRuns == null ? 0 : batsmanRuns;
    }

    public void setBatsmanRuns(Integer value) {
        this.batsmanRuns = value == null ? 0 : value;
    }

    public Integer getTeamRuns() {
        return teamRuns == null ? 0 : teamRuns;
    }

    public void setTeamRuns(Integer value) {
        this.teamRuns = value == null ? 0 : value;
    }

    public String getBallType() {
        return ballType;
    }

    public void setBallType(String value) {
        this.ballType = value;
    }

    public boolean isLegalBall() {
        return legalBall;
    }

    public void setLegalBall(boolean value) {
        this.legalBall = value;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String value) {
        this.description = value;
    }

    public boolean isWicket() {
        return wicket;
    }

    public void setWicket(boolean value) {
        this.wicket = value;
    }

    public String getWicketType() {
        return wicketType;
    }

    public void setWicketType(String value) {
        this.wicketType = value;
    }

}

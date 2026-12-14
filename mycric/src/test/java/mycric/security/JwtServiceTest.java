package mycric.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Date;
import java.util.List;

import javax.crypto.SecretKey;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.util.ReflectionTestUtils;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

class JwtServiceTest {

        private static final String SECRET = "MyCricCricketScoreApplicationJwtSecretKey2026VeryStrongSecretKeyForHS512Authentication";
        private static final String USERNAME = "user@example.com";

        private JwtService jwtService;

        @BeforeEach
        void setUp() {
                jwtService = new JwtService();
                ReflectionTestUtils.setField(jwtService, "jwtSecret", SECRET);
                ReflectionTestUtils.setField(jwtService, "jwtExpiration", 60_000L);
        }

        @Test
        void generatedTokenCanBeVerified() {
                var authentication = UsernamePasswordAuthenticationToken.authenticated(
                                USERNAME,
                                null,
                                List.of(new SimpleGrantedAuthority("ROLE_USER")));

                String token = jwtService.generateToken(authentication);

                assertEquals(USERNAME, jwtService.extractUsername(token));
                assertTrue(jwtService.isTokenValid(token, USERNAME));
        }

        @Test
        void acceptsTokensSignedWithPreviouslyDecodedBase64Secret() {
                SecretKey previousKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET));
                String token = Jwts.builder()
                                .subject(USERNAME)
                                .claim("role", "ROLE_USER")
                                .issuedAt(new Date())
                                .expiration(new Date(System.currentTimeMillis() + 60_000L))
                                .signWith(previousKey, Jwts.SIG.HS384)
                                .compact();

                assertEquals(USERNAME, jwtService.extractUsername(token));
                assertTrue(jwtService.isTokenValid(token, USERNAME));
        }
}


package mycric.config;

import mycric.security.JwtAuthenticationFilter;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.http.HttpMethod;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;

import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.core.userdetails.UserDetailsService;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import org.springframework.web.cors.CorsConfigurationSource;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

        private final JwtAuthenticationFilter jwtAuthenticationFilter;

        public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter) {
                this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        }

        @Bean
        public PasswordEncoder passwordEncoder() {
                return new BCryptPasswordEncoder();
        }

        @Bean
        public AuthenticationProvider authenticationProvider(
                        UserDetailsService userDetailsService,
                        PasswordEncoder passwordEncoder) {

                DaoAuthenticationProvider provider = new DaoAuthenticationProvider();
                provider.setUserDetailsService(userDetailsService);
                provider.setPasswordEncoder(passwordEncoder);

                return provider;
        }

        @Bean
        public AuthenticationManager authenticationManager(
                        AuthenticationConfiguration configuration) throws Exception {
                return configuration.getAuthenticationManager();
        }

        @Bean
        public SecurityFilterChain securityFilterChain(
                        HttpSecurity http,
                        AuthenticationProvider authenticationProvider,
                        CorsConfigurationSource corsConfigurationSource) throws Exception {

                http
                                .csrf(csrf -> csrf.disable())

                                .cors(cors -> cors.configurationSource(corsConfigurationSource))

                                .sessionManagement(session -> session
                                                .sessionCreationPolicy(SessionCreationPolicy.STATELESS))

                                .exceptionHandling(exceptions -> exceptions
                                                .authenticationEntryPoint((request, response, exception) -> response
                                                                .sendError(HttpServletResponse.SC_UNAUTHORIZED))
                                                .accessDeniedHandler((request, response, exception) -> response
                                                                .sendError(HttpServletResponse.SC_FORBIDDEN)))

                                .authorizeHttpRequests(auth -> auth

                                                // CORS
                                                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                                                // Public endpoints
                                                .requestMatchers("/", "/api/test").permitAll()
                                                .requestMatchers("/api/auth/**").permitAll()

                                                // Swagger
                                                .requestMatchers(
                                                                "/swagger-ui/**",
                                                                "/swagger-ui.html",
                                                                "/v3/api-docs/**")
                                                .permitAll()

                                                // WebSocket
                                                .requestMatchers("/ws/**").permitAll()

                                                // Public GET APIs
                                                .requestMatchers(HttpMethod.GET,
                                                                "/api/tournaments", "/api/tournaments/**")
                                                .permitAll()

                                                .requestMatchers(HttpMethod.GET,
                                                                "/api/teams", "/api/teams/**")
                                                .permitAll()

                                                .requestMatchers(HttpMethod.GET,
                                                                "/api/players", "/api/players/**")
                                                .permitAll()

                                                .requestMatchers(HttpMethod.GET,
                                                                "/api/matches", "/api/matches/**")
                                                .permitAll()

                                                .requestMatchers(HttpMethod.GET,
                                                                "/api/scores", "/api/scores/**")
                                                .permitAll()

                                                .requestMatchers(HttpMethod.GET,
                                                                "/api/innings", "/api/innings/**")
                                                .permitAll()

                                                // User management - ADMIN only
                                                .requestMatchers("/api/admin/users/**").hasRole("ADMIN")
                                                .requestMatchers("/api/users/**").hasRole("ADMIN")

                                                // Tournament management - ADMIN only
                                                .requestMatchers(HttpMethod.POST,
                                                                "/api/tournaments", "/api/tournaments/**")
                                                .hasRole("ADMIN")

                                                .requestMatchers(HttpMethod.PUT,
                                                                "/api/tournaments", "/api/tournaments/**")
                                                .hasRole("ADMIN")

                                                .requestMatchers(HttpMethod.PATCH,
                                                                "/api/tournaments", "/api/tournaments/**")
                                                .hasRole("ADMIN")

                                                .requestMatchers(HttpMethod.DELETE,
                                                                "/api/tournaments", "/api/tournaments/**")
                                                .hasRole("ADMIN")

                                                // Team management - ADMIN and ORGANIZER
                                                .requestMatchers(HttpMethod.POST,
                                                                "/api/teams", "/api/teams/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                .requestMatchers(HttpMethod.PUT,
                                                                "/api/teams", "/api/teams/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                .requestMatchers(HttpMethod.PATCH,
                                                                "/api/teams", "/api/teams/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                .requestMatchers(HttpMethod.DELETE,
                                                                "/api/teams", "/api/teams/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                // Player management - ADMIN and ORGANIZER
                                                .requestMatchers(HttpMethod.POST,
                                                                "/api/players", "/api/players/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                .requestMatchers(HttpMethod.PUT,
                                                                "/api/players", "/api/players/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                .requestMatchers(HttpMethod.PATCH,
                                                                "/api/players", "/api/players/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                .requestMatchers(HttpMethod.DELETE,
                                                                "/api/players", "/api/players/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                // Match write endpoints.
                                                // SCORER is included because match scoring/start
                                                // endpoints may also be under /api/matches/**.
                                                // MatchServiceImpl must separately deny SCORER
                                                // from creating, editing or deleting matches.
                                                .requestMatchers(HttpMethod.POST,
                                                                "/api/matches", "/api/matches/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.PUT,
                                                                "/api/matches", "/api/matches/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.PATCH,
                                                                "/api/matches", "/api/matches/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.DELETE,
                                                                "/api/matches", "/api/matches/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER")

                                                // Score APIs
                                                .requestMatchers(HttpMethod.POST, "/api/scores/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.PUT, "/api/scores/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.PATCH, "/api/scores/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.DELETE, "/api/scores/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                // Innings scoring APIs
                                                .requestMatchers(HttpMethod.POST, "/api/innings/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.PUT, "/api/innings/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.PATCH, "/api/innings/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                .requestMatchers(HttpMethod.DELETE, "/api/innings/**")
                                                .hasAnyRole("ADMIN", "ORGANIZER", "SCORER")

                                                // All remaining endpoints require authentication
                                                .anyRequest().authenticated())

                                .authenticationProvider(authenticationProvider)

                                .addFilterBefore(
                                                jwtAuthenticationFilter,
                                                UsernamePasswordAuthenticationFilter.class);

                return http.build();
        }
}

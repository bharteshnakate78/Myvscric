package mycric.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
public class CorsConfig {

        @Bean
        public CorsConfigurationSource corsConfigurationSource() {

                CorsConfiguration configuration = new CorsConfiguration();

                // =========================================================
                // ALLOWED FRONTENDS
                // =========================================================

                configuration.setAllowedOriginPatterns(
                                List.of(
                                                "http://localhost:*",
                                                "http://127.0.0.1:*",
                                                "https://*.vercel.app"));

                // =========================================================
                // METHODS
                // =========================================================

                configuration.setAllowedMethods(
                                List.of(
                                                "GET",
                                                "POST",
                                                "PUT",
                                                "DELETE",
                                                "PATCH",
                                                "OPTIONS"));

                // =========================================================
                // HEADERS
                // =========================================================

                configuration.setAllowedHeaders(
                                List.of("*"));

                // =========================================================
                // EXPOSED HEADERS
                // =========================================================

                configuration.setExposedHeaders(
                                List.of(
                                                "Authorization",
                                                "Content-Type"));

                // =========================================================
                // CREDENTIALS
                // =========================================================

                configuration.setAllowCredentials(true);

                // =========================================================
                // REGISTER CORS
                // =========================================================

                UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();

                source.registerCorsConfiguration(
                                "/**",
                                configuration);

                return source;
        }
}
package io.kafbat.ui.config;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.concurrent.atomic.AtomicReference;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.server.RequestPath;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import reactor.core.publisher.Mono;

/**
 * Serves the Vue 3 / Element Plus frontend ("frontend-vue") build from an
 * external directory under the /new-ui URL prefix. The directory content is
 * injected at image-build time (see Dockerfile.vue), so the legacy React UI
 * (served from the classpath under /) and the new UI can coexist in the same
 * application for side-by-side comparison.
 */
@Slf4j
@Configuration
public class VueStaticConfig {

  private static final String PREFIX = "/new-ui";

  private final String staticDir;
  private final AtomicReference<String> cachedIndexFile = new AtomicReference<>();

  public VueStaticConfig(
      @Value("${kafka.ui.new-ui.static-dir:/app/new-ui-static}") String staticDir) {
    this.staticDir = staticDir;
  }

  @Bean
  public RouterFunction<ServerResponse> newUiStaticRouter() {
    return RouterFunctions.route()
        .GET(PREFIX,
            request -> ServerResponse.status(HttpStatus.FOUND)
                .location(URI.create(PREFIX + "/")).build())
        .GET(PREFIX + "/**", this::serve)
        .build();
  }

  private Mono<ServerResponse> serve(ServerRequest request) {
    RequestPath requestPath = request.requestPath();
    String contextPath = requestPath.contextPath().value();
    String withinApplication = requestPath.pathWithinApplication().value();
    String relative = withinApplication.length() > PREFIX.length()
        ? withinApplication.substring(PREFIX.length())
        : "/";

    Path root = Paths.get(staticDir).toAbsolutePath().normalize();
    Path target = root;
    if (!relative.isBlank() && !"/".equals(relative)) {
      target = root.resolve(relative.substring(1)).normalize();
    }

    if (!target.startsWith(root) || !Files.isRegularFile(target)) {
      // SPA fallback: serve the rendered index.html for unknown paths
      String index = Files.isRegularFile(root.resolve("index.html"))
          ? renderIndex(contextPath, root)
          : null;
      if (index == null) {
        log.warn("Vue UI static dir {} does not contain index.html", root);
        return ServerResponse.notFound().build();
      }
      return ServerResponse.ok().contentType(MediaType.TEXT_HTML).bodyValue(index);
    }

    MediaType mediaType = MediaTypeFactory
        .getMediaType(target.getFileName().toString())
        .orElse(MediaType.APPLICATION_OCTET_STREAM);
    return ServerResponse.ok()
        .contentType(mediaType)
        .body(BodyInserters.fromResource(new FileSystemResource(target)));
  }

  private String renderIndex(String contextPath, Path root) {
    String cached = cachedIndexFile.get();
    if (cached != null) {
      return cached;
    }
    try {
      String rendered = Files.readString(root.resolve("index.html"))
          .replace("\"./assets/", "\"" + contextPath + PREFIX + "/assets/")
          .replace("\"assets/", "\"" + contextPath + PREFIX + "/assets/")
          .replace("NEWUI-BASE-PATH", contextPath + PREFIX);
      cachedIndexFile.set(rendered);
      return rendered;
    } catch (Exception e) {
      throw new IllegalStateException("Failed to render Vue UI index.html", e);
    }
  }
}
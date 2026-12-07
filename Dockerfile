FROM node:24-slim AS contracts
WORKDIR /contract
COPY contract/package.json contract/package-lock.json ./
RUN npm ci
COPY contract/ ./
RUN npx hardhat build

FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
RUN ./gradlew --no-daemon dependencies > /dev/null 2>&1 || true
COPY src src
COPY --from=contracts /contract/artifacts contract/artifacts
RUN ./gradlew --no-daemon bootJar -x test

FROM eclipse-temurin:25-jre AS runtime
RUN useradd --system --uid 10001 pyro
WORKDIR /app
COPY --from=build /workspace/build/libs/*.jar app.jar
USER pyro
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]

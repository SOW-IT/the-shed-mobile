import { describe, expect, test } from "vitest";
import { findJavaHome } from "./javaHome.mjs";

const SDKMAN = "/Users/me/.sdkman/candidates/java";

const finder = ({ env = {}, java = [], tool = {}, sdkman = [] } = {}) => findJavaHome({
  env,
  home: "/Users/me",
  hasJava: (dir) => java.includes(dir),
  javaHomeTool: (version) => tool[version] ?? "",
  list: (dir) => (dir === SDKMAN ? sdkman : []),
});

describe("findJavaHome", () => {
  test("keeps a JAVA_HOME that has a java", () => {
    expect(finder({ env: { JAVA_HOME: "/jdk" }, java: ["/jdk", "/mac21"], tool: { 21: "/mac21" } })).toEqual({ home: "/jdk", from: "JAVA_HOME" });
  });

  test("asks java_home for 21 when JAVA_HOME has no java", () => {
    expect(finder({ env: { JAVA_HOME: "/opt/homebrew/opt/openjdk" }, java: ["/mac21"], tool: { 21: "/mac21" } }))
      .toEqual({ home: "/mac21", from: "/usr/libexec/java_home -v 21" });
  });

  test("takes java_home's 17+ when it has no 21", () => {
    expect(finder({ java: ["/mac17"], tool: { "17+": "/mac17" } })).toEqual({ home: "/mac17", from: "/usr/libexec/java_home -v 17+" });
  });

  test("prefers sdkman's 21 over newer and older ones, and skips current and anything below 17", () => {
    const sdkman = ["11.0.2-tem", "17.0.18-amzn", "21.0.4-tem", "25.0.1-tem", "current"];
    expect(finder({ sdkman, java: sdkman.map((name) => `${SDKMAN}/${name}`) })).toEqual({ home: `${SDKMAN}/21.0.4-tem`, from: "sdkman" });
  });

  test("falls back to the newest sdkman 17+ when there is no 21", () => {
    const sdkman = ["17.0.18-amzn", "25.0.1-tem", "11.0.2-tem"];
    expect(finder({ sdkman, java: sdkman.map((name) => `${SDKMAN}/${name}`) }).home).toBe(`${SDKMAN}/25.0.1-tem`);
  });

  test("reads sdkman from SDKMAN_DIR", () => {
    const found = findJavaHome({
      env: { SDKMAN_DIR: "/sdk" },
      home: "/Users/me",
      hasJava: (dir) => dir === "/sdk/candidates/java/21.0.4-tem",
      javaHomeTool: () => "",
      list: (dir) => (dir === "/sdk/candidates/java" ? ["21.0.4-tem"] : []),
    });
    expect(found).toEqual({ home: "/sdk/candidates/java/21.0.4-tem", from: "sdkman" });
  });

  test("uses Homebrew's openjdk last", () => {
    expect(finder({ java: ["/opt/homebrew/opt/openjdk"] })).toEqual({ home: "/opt/homebrew/opt/openjdk", from: "Homebrew" });
  });

  test("names what it tried when there is no Java", () => {
    expect(() => finder({ env: { JAVA_HOME: "/gone" } })).toThrow(/Java 17 or later.*JAVA_HOME: \/gone.*sdk install java 21-tem/);
  });
});

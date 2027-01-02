import { describe, expect, it } from "vitest";
import { erasableDatabaseUrl, prismaTargets, refuseOverrides } from "./local-database.mjs";

const at = (database: string, host = "localhost:5432") => `postgresql://owner:s3cret@${host}/${database}`;
const LOCAL = at("acyncravers");
const NEON = at("acyncravers", "ep-cool-1-pooler.ap-southeast-1.aws.neon.tech");

describe("erasableDatabaseUrl", () => {
  it("accepts this project's databases on this computer", () => {
    expect(erasableDatabaseUrl(`${at("acyncravers")}?schema=public`, "development")).toContain("/acyncravers?schema=public");
    for (const host of ["localhost:5432", "127.0.0.1", "[::1]:5432"]) {
      expect(() => erasableDatabaseUrl(at("acyncravers_test", host), "test"), host).not.toThrow();
    }
    expect(() => erasableDatabaseUrl(at("acyncravers_sim_e2e"), "e2e")).not.toThrow();
  });

  it("refuses a hosted database whatever its name, without printing the address", () => {
    for (const [name, use] of [["acyncravers", "development"], ["acyncravers_test", "test"], ["acyncravers_e2e", "e2e"]] as const) {
      const run = () => erasableDatabaseUrl(at(name, "ep-cool-1.aws.neon.tech"), use);
      expect(run).toThrow(/not on this computer/);
      expect(run).not.toThrow(/s3cret/);
    }
    expect(() => erasableDatabaseUrl(at("acyncravers", "localhost.evil.test"), "development")).toThrow(/not on this computer/);
  });

  it("accepts three spellings of this computer and no other way to write one", () => {
    for (const host of ["[::ffff:127.0.0.1]", "[::ffff:5db8:d822]", "0.0.0.0", "127.1", "2130706433", "LOCALHOST", "localhost.", "localhost,ep-x.neon.tech", "localhost%2Cep-x.neon.tech", "ep-x%2Eneon.tech", "%2Ftmp", ""]) {
      expect(() => erasableDatabaseUrl(`postgresql://${host ? `u@${host}` : ""}/acyncravers_test`, "test"), host).toThrow(/Refusing/);
    }
    for (const raw of ["socket:/tmp?db=acyncravers_test", "/tmp acyncravers_test", "postgresql:///acyncravers_test?host=/tmp", "postgresql://localhost@ep-x.neon.tech/acyncravers_test", "prisma+postgres://localhost/acyncravers_test"]) {
      expect(() => erasableDatabaseUrl(raw, "test"), raw).toThrow(/Refusing/);
    }
    expect(erasableDatabaseUrl(at("acyncravers_test", "[0:0:0:0:0:0:0:1]:5432"), "test")).toContain("@[::1]:5432/");
  });

  it("always names the port, so that PGPORT can't choose another server", () => {
    expect(erasableDatabaseUrl(at("acyncravers_test", "127.0.0.1"), "test")).toContain("@127.0.0.1:5432/");
  });

  it("refuses options that could lead to another server", () => {
    for (const option of ["host=ep-x.neon.tech", "port=55440", "user=other", "database=neondb", "options=x", "HOST=ep-x.neon.tech", "%68ost=ep-x.neon.tech", "hostaddr=192.0.2.1", "service=x", "schema=public&host=ep-x.neon.tech"]) {
      expect(() => erasableDatabaseUrl(`${at("acyncravers_test")}?${option}`, "test"), option).toThrow(/not allowed/);
    }
  });

  it("refuses another project's database, and one meant for another use", () => {
    for (const name of ["other_project_test", "postgres", "", "acyncravers", "acyncravers_e2e", "x_acyncravers_test", "acyncravers_test/../postgres"]) {
      expect(() => erasableDatabaseUrl(at(name), "test"), name).toThrow(/Refusing/);
    }
    expect(() => erasableDatabaseUrl(at("acyncravers_test"), "e2e")).toThrow(/_e2e/);
    expect(() => erasableDatabaseUrl(at("other_project"), "development")).toThrow(/start with acyncravers/);
  });

  it("refuses a missing, broken or non-PostgreSQL address", () => {
    for (const raw of [undefined, "", "nonsense", "mysql://u:p@localhost/acyncravers"]) {
      expect(() => erasableDatabaseUrl(raw, "development"), String(raw)).toThrow(/Refusing to run/);
    }
  });
});

describe("prismaTargets", () => {
  const CONFIG = "/project/prisma.config.ts";
  const run = (command: string, raw: string | undefined = LOCAL) => prismaTargets(["node", "prisma", ...command.split(" ").filter(Boolean)], raw, CONFIG);
  const ERASING = ["migrate reset", "migrate reset --force", "migrate dev", "migrate dev --name x", "db push", "db push --force-reset", "db execute --file x.sql", "db execute --stdin"];

  it("checks every command that can erase data", () => {
    for (const command of ERASING) {
      expect(() => run(command, NEON), command).toThrow(/not on this computer/);
      expect(run(command), command).toEqual([LOCAL]);
    }
  });

  it("finds the command when options stand between its words", () => {
    for (const command of [`migrate --config ${CONFIG} reset --force`, `migrate --config=${CONFIG} dev`, `--config ${CONFIG} migrate reset`, "migrate --schema prisma/schema.prisma reset", "db --schema p push", "migrate --preview-feature reset", "db --file x.sql execute", "migrate --name deploy reset", "migrate --file reset deploy"]) {
      expect(() => run(command, NEON), command).toThrow(/not on this computer/);
    }
  });

  it("checks --url as well as the settings", () => {
    for (const command of [`migrate dev --url ${NEON}`, `migrate dev --url=${NEON}`, `db push --url ${NEON}`, `db --url ${NEON} push`, `db push --url ${LOCAL} --url ${NEON}`]) {
      expect(() => run(command), command).toThrow(/not on this computer/);
    }
    expect(() => run("migrate dev --url")).toThrow(/Refusing/);
    expect(() => run("migrate dev --url=")).toThrow(/Refusing/);
    expect(() => run(`migrate dev --url ${LOCAL}`, NEON)).toThrow(/not on this computer/);
    expect(run(`db push --url ${at("acyncravers_copy")}`)).toEqual([LOCAL, at("acyncravers_copy")]);
  });

  it("refuses another settings file", () => {
    for (const command of ["migrate reset --config other.ts", "migrate --config=/tmp/prisma.config.ts dev", "db execute --config", `migrate reset --config ${CONFIG} --config other.ts`]) {
      expect(() => run(command), command).toThrow(/only this project's prisma.config.ts/);
    }
  });

  it("checks a command it doesn't know", () => {
    for (const command of ["migrate drop", "db wipe", "mcp", "dev", "migrate"]) expect(() => run(command, NEON), command).toThrow(/not on this computer/);
  });

  it("leaves releases and the install step alone", () => {
    for (const command of ["", "--version", "generate", "validate", "migrate deploy", "migrate status", "migrate deploy --schema prisma/schema.prisma", "migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code", "db seed"]) {
      expect(run(command, NEON), command).toBeNull();
    }
    expect(run("generate", "")).toBeNull();
  });
});

describe("refuseOverrides", () => {
  it("lets no npm command name another database or settings file", () => {
    for (const arg of ["--url", `--url=${NEON}`, "--config", "--config=other.ts", "-url", "--URL=x"]) {
      expect(() => refuseOverrides(["migrate", "dev", arg]), arg).toThrow(/not allowed here/);
      expect(() => refuseOverrides(["migrate", "dev", arg]), arg).not.toThrow(/s3cret/);
    }
    expect(() => refuseOverrides(["migrate", "dev", "--name", "add_url"])).not.toThrow();
  });
});

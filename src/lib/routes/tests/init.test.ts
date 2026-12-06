import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

const listen = jest.fn<(options: object) => Promise<void>>();
const addHook = jest.fn();
const fakeApp = {
  setValidatorCompiler: jest.fn(),
  setSerializerCompiler: jest.fn(),
  addHook,
  listen,
  close: jest.fn(),
  log: { info: jest.fn(), error: jest.fn() },
};

jest.unstable_mockModule("fastify", () => ({ default: () => fakeApp }));
jest.unstable_mockModule("dotenv", () => ({ default: { config: jest.fn() } }));

const { init } = await import("../../../init.ts");

describe("init", () => {
  let exit: jest.SpiedFunction<typeof process.exit>;

  beforeEach(() => {
    jest.clearAllMocks();
    listen.mockResolvedValue(undefined);
    exit = jest
      .spyOn(process, "exit")
      .mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    exit.mockRestore();
    process.removeAllListeners("SIGINT");
    process.removeAllListeners("SIGTERM");
  });

  it("sets up the Zod compilers and starts listening on port 8090", async () => {
    await init(async () => undefined);

    expect(fakeApp.setValidatorCompiler).toHaveBeenCalled();
    expect(fakeApp.setSerializerCompiler).toHaveBeenCalled();
    expect(listen).toHaveBeenCalledWith({ port: 8090, host: "0.0.0.0" });
  });

  it("runs the content with the app before listening", async () => {
    const content = jest.fn<(app: unknown) => Promise<void>>(
      async (): Promise<void> => {
        expect(listen).not.toHaveBeenCalled();
      },
    );

    await init(content);

    expect(content).toHaveBeenCalledWith(fakeApp);
  });

  it("stops the process when the content fails", async () => {
    await init(async () => {
      throw new Error("Indexes failed");
    });

    expect(listen).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("closes the app on SIGTERM", async () => {
    fakeApp.close.mockReturnValue(new Promise(() => undefined));
    await init(async () => undefined);

    process.emit("SIGTERM");

    expect(fakeApp.close).toHaveBeenCalled();
  });
});

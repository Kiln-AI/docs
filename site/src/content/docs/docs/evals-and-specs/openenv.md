---
title: "OpenEnv"
description: "Run your agents and evals against an OpenEnv server: a reproducible, isolated copy of the tools and data they work with"
---
An [OpenEnv](https://github.com/openenv/OpenEnv) server is an environment that serves an agent's tools, and the data behind them, from a state you control. Connect one to Kiln and your agent calls its tools like any other, but every run starts from a known state, and nothing it does touches a real system.

That matters most for evals. An agent whose tools write to a real database, or read data that changes, can't be evaluated reliably: the same input gives a different result tomorrow, and a test run might send a real email. Run it against an OpenEnv server instead, and each eval case starts in its own fresh copy of the world, and the judge can check what the agent actually changed.

<figure style="max-width:600px">

![The same agent and tools, pointed at production systems or at an OpenEnv server for evals](../../../../assets/openenv-overview.png)

<figcaption><p>In production your agent's tools reach real systems. In evals, the same tools reach an OpenEnv server instead.</p></figcaption>
</figure>

:::tip
**Build an OpenEnv server with Kiln Seahaven**

[Kiln Seahaven](https://github.com/Kiln-AI/Seahaven) is an open-source framework for building realistic copies of your product's tools and data, served as an OpenEnv server.
:::

### How It Works

* **Kiln connects, it doesn't host.** You run the OpenEnv server yourself, locally or remotely, and give Kiln its URL. Kiln never starts or stops it.
* **Tools come from the server.** Kiln lists the server's tools live, and they appear in your tool pickers next to MCP servers, search tools and code tools.
* **Each run is an episode.** A run that uses the server's tools opens its own session, resets the environment before the model is called, and closes it when the run ends. The arguments it resets with decide the starting state, for example which company's data is loaded, or which user the agent acts as.
* **Evals are grounded in the environment.** The [Eval Builder](/docs/evals-and-specs/specifications/) checks each planned case against real data in the server, saves each case's starting point, and gives the judge the facts it found plus the environment's final state.

### Connecting an OpenEnv Server

Start your OpenEnv server, then in Kiln open "Tools" > "Add Tools" > "OpenEnv Servers" > "Connect", and fill in the fields below. Like other tools, an OpenEnv server is connected at the project level (see [Connecting Tools](/docs/tools-and-mcp/#connecting-tools)).

* **Name** and **Description**: fields for you and your team to identify the server.
* **Server URL**: the base URL of the running server, for example `http://127.0.0.1:8000`. It must start with `http://` or `https://`.

<!-- TODO: screenshot of the "Connect OpenEnv Server" form -->

Kiln checks the server answers before saving it. If it doesn't, you'll see "Can't Reach OpenEnv Server": check the server is running, the URL is correct, and, for a remote server, your network connection.

Once connected, the server's page shows its version and its **Available Tools**, both read live from the server.

:::note
Kiln doesn't send authentication headers to OpenEnv servers. Use a server that is reachable without them, such as one running on your own machine or private network.
:::

### Environment Presets

An Environment Preset is a named set of reset arguments: the starting state a run begins from. For example, "Small Startup" and "Large Company, Admin User" might load different data into the same server.

<figure>

![Environment Presets on an OpenEnv server's page](../../../../assets/openenv-environment-presets.png)

<figcaption><p>Environment Presets on the server's page</p></figcaption>
</figure>

To add one, open the server from the "Tools" page, then click **Add Environment Preset**:

* **Name**: shown in the Environment Preset dropdown on the run page.
* **Description**: shown under the name in that dropdown.
* **Reset Arguments**: passed to the server's `reset()`. Which arguments exist depends on the server.

If the server publishes a reset schema, Kiln shows the reset arguments as a form, and fields you leave empty aren't sent. Otherwise, or if the schema uses something the form can't show, you write them as a JSON object in **Raw JSON** mode.

The first preset is the default. Use **Clone** from a preset's menu to start a new one from an existing one.

### Running Your Task with OpenEnv Tools

Select the server's tools on the "Run" screen, like any other tool (see [Using Tools](/docs/tools-and-mcp/#using-tools)). They're grouped under "OpenEnv Server: {name}".

Once your tools use an OpenEnv server, an **Environment Preset** dropdown appears under "Advanced Options". Pick the starting state for this run. Kiln remembers your last choice for each task and server.

<figure style="max-width:375px">

![The Environment Preset dropdown on the run page](../../../../assets/openenv-environment-preset-dropdown.png)

<figcaption><p>Picking an Environment Preset for a run</p></figcaption>
</figure>

After a run, the run's sidebar has an **OpenEnv** section showing the server, its version, and the preset or reset arguments the run started from. The tool calls the agent made appear in "All Messages", like any other tool.

<figure style="max-width:300px">

![The OpenEnv section of a run's sidebar](../../../../assets/openenv-run-sidebar.png)

<figcaption><p>The OpenEnv section of a run's sidebar</p></figcaption>
</figure>

Some rules worth knowing:

* **One OpenEnv server per run.** A run's tools can come from only one OpenEnv server. This counts tools reached through [code tools](/docs/tools-and-mcp/code-tools/) and [Kiln tasks as tools](/docs/agents/#kiln-tasks-as-tools) too.
* **Code tools can call OpenEnv tools.** Add them to a code tool's Tool Access list, and they work whenever the code tool runs inside an episode.
* **Fine-tuning isn't supported yet.** OpenEnv tools aren't offered when choosing tools for a [fine-tune](/docs/fine-tuning/fine-tuning-for-tool-use/).
* **Python library:** streaming runs can't use an OpenEnv server. Use `invoke()`.

#### Multi-turn Conversations

In a [multi-turn task](/docs/tasks/#multi-turn-tasks), the whole conversation is one episode: Kiln resets the environment on the first turn, and every later turn continues in the same session. Because of that:

* You can only continue from the latest turn. Conversations that use an OpenEnv server can't be forked.
* Sessions end after 30 minutes without a message, when Kiln restarts, or if the server ends them. Click **New Chat** to start a new conversation.
* To switch to a different OpenEnv server, or to run without one, start a new conversation.

### Evals Grounded in an OpenEnv Server

:::note
Grounded evals are built with the [Eval Builder](/docs/evals-and-specs/specifications/), which requires a Kiln Pro account.
:::

To build an eval that runs in your OpenEnv server, open "Evals" > "Create Eval", describe what the eval should check, and make sure the run configuration under **Write My Eval** uses the server's tools. If it does, the config is marked "+ OpenEnv". To use a different run configuration, click the config, and Kiln tells you which OpenEnv server the eval will use.

<figure style="max-width:250px">

![The run configuration under Write My Eval, marked + OpenEnv](../../../../assets/openenv-eval-builder-config.png)

<figcaption><p>A run configuration that uses an OpenEnv server</p></figcaption>
</figure>

Kiln reads the server's reset schema to learn which starting states the environment offers, along with the description written for each reset argument. It plans cases across those starting states, so a server with a clear, well-described reset schema gets a more varied eval. Without a schema, every case starts from the server's default state.

The builder then adds a step before generating data. A grounding agent works inside your server through its tools, and for each planned case:

* **Finds a starting point**: the reset arguments the case starts from.
* **Fits the case to real data**: for single-turn tasks it writes the input from data in the server; for multi-turn tasks it fits the planned conversation to it.
* **Writes Judge Guidance**: the starting point, the facts it found (each with the tool call that showed them), and the expected outcome.

Pick the grounding agent's model under "Eval Planning" in the builder's settings. It works through your server's tools, so it needs a model with tool calling.

:::caution
Grounding runs an agent with many model calls per case, before any data is generated, so expect it to use considerable credits.
:::

When a case needs something the environment doesn't have, such as an order to refund, Kiln tries another starting state, or adds what's missing if the server offers setup arguments. Cases that still don't fit are dropped, and Kiln tells you why. If too many are dropped, use **Refine Plan** and Kiln will plan around what didn't fit.

On the review screen, each case shows its **Judge Guidance** and the **Environment Options** it starts from.

<figure style="max-width:400px">

![A case's Judge Guidance on the Eval Builder review screen](../../../../assets/openenv-judge-guidance.png)

<figcaption><p>A case's Judge Guidance: its starting point, the facts Kiln found in the environment, and the expected outcome</p></figcaption>
</figure>

#### How Grounded Evals are Judged

A judge on a grounded eval reads two things beyond the agent's output and trace:

* **The case's judge guidance**: the facts to check the answer against, and the expected outcome. In a judge prompt it's `{{ reference_data.judge_guidance }}`.
* **The environment's final state**: what the server reports from `state()` after the agent finishes, so the judge can check what the agent actually changed. In a judge prompt it's `{{ openenv_episode.final_state }}`.

Judges you add to a grounded eval later get both in their default judge prompt. [Code judges](/docs/evals-and-specs/code-judges/) can declare an `openenv_episode` parameter to read the episode, including its final state.

#### Running a Grounded Eval

The eval's page shows which **OpenEnv Server** its cases run in. When you run it:

* **Each case starts from its own fresh episode**, reset with the arguments saved on that case.
* **Run configurations must use the same server.** A run configuration whose tools use a different OpenEnv server is refused, and "Run All" skips it.

You can still compare run configurations that don't use OpenEnv tools at all, for example against the tools in your project. They run the same inputs without a session.

### Building an OpenEnv Server

Any OpenEnv environment works with Kiln, and you don't write any Kiln-specific code. There are two ways to get one:

* **With Kiln Seahaven**: the quickest path, and it works with Kiln out of the box.
* **On your own**: build it with OpenEnv directly, or use one you already have. A few settings make it work much better with Kiln.

#### With Kiln Seahaven

<div style="position:relative;padding-bottom:56.25%;height:0;margin:1.5rem 0;"><iframe src="https://www.youtube.com/embed/E1l-EKsO0Q8" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;border-radius:8px" allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture" allowfullscreen title="Kiln Seahaven video"></iframe></div>

[Kiln Seahaven](https://github.com/Kiln-AI/Seahaven) does the heavy lifting for you. You write your world's tables and tools, and it handles the rest:

* **Fixtures are starting states.** A Seahaven fixture is a frozen starting state, such as `small_startup` or `big_co`. Your server's reset schema lists them with their descriptions, so the Eval Builder spreads cases across them, and each one makes a natural Environment Preset.
* **Setup SQL fills the gaps.** Seahaven's `setup_sql` reset argument changes a fixture's rows for a single episode. When a planned case needs something a fixture doesn't have, Kiln can add it with setup SQL, instead of dropping the case or making you build a new fixture.
* **Judges grade the state, automatically.** Seahaven logs every row the agent changes, with no code from you, and includes the log in the final state. The judge sees exactly what the agent did, not just what it said.
* **One command to serve.** `seahaven serve` runs your world as an OpenEnv server on your machine, at `http://127.0.0.1:8000`, ready to connect to Kiln. It also has a web console at `/console`, where you can call tools and inspect the data yourself.
* **Parallel and reproducible.** Every session gets its own isolated copy of the world, a server allows 500 sessions at once by default, and the same fixture and seed replay the same run.

Bump your world's version whenever you change its tables or tools, so Kiln knows its earlier results are out of date. See the [Seahaven docs](https://github.com/Kiln-AI/Seahaven#quickstart) to build one.

#### On Your Own

If you build your own server, or use one you already have, check these settings:

* **Allow concurrent sessions.** OpenEnv allows only 1 session at a time by default, which makes evals run one case at a time. Kiln runs up to 25 cases at once per eval run, each in its own session, so set `max_concurrent_envs` to match how many you want to run in parallel: 25 to run one eval at full speed, more if you run several evals at once. Concurrent sessions also need state kept per session (`SUPPORTS_CONCURRENT_SESSIONS = True`). When the server is full, Kiln waits for a session to free up, for up to 30 minutes.
* **Implement `state()`.** The trace only shows what the agent said and what its tools returned, which isn't always what actually changed in the environment. The final state is how the judge checks what really happened, so a grounded eval requires it: a case whose episode ends without one fails.
* **Bump the version whenever tools or data change.** Kiln identifies an environment by the name and version from its `/metadata`, and reuses results generated against the same version. OpenEnv's default `get_metadata()` reports version `1.0.0` for every environment, so override it.
* **Publish a reset schema.** It powers the Environment Preset form, and the Eval Builder [plans its cases from it](#evals-grounded-in-an-openenv-server). Write a clear, detailed description for each reset argument.

### Learn More

* [OpenEnv on GitHub](https://github.com/openenv/OpenEnv): the environment standard, and how to write an environment
* [Kiln Seahaven](https://github.com/Kiln-AI/Seahaven): build a realistic copy of your product's tools and data, served as an OpenEnv server
* [Eval Builder](/docs/evals-and-specs/specifications/): build a grounded eval
* [Tools & MCP](/docs/tools-and-mcp/): the other ways to give your agent tools

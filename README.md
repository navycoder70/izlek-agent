# İzlek · Build a tool-using agent

[Agent studio](https://navycoder70.github.io/izlek-agent/?lang=en) · [Türkçe](README.tr.md) · [Architecture](docs/architecture.md) · [Evaluation and policy](src/policy.json)

Define an order-support agent, choose its tools, control its score threshold and inspect each proposal. Run a matrix of twenty fictional support cases. No API credentials are required.

![İzlek studio](docs/demo.png)

## Two execution modes

- **GitHub Pages** reads the seven next-token scores precomputed for each of 28 structured inputs. The UI runs the actual controller, permissions, tool functions and approval gates in the browser. It does not download the language model.
- **Local CLI** loads the pinned SmolLM2-135M causal language model with the trained output adapter. Each step sends the current task and observed state to Python. The model proposes a tool. The same JavaScript controller accepts or rejects the action. A mock draft requires an explicit yes.

The controller separately checks the expected tool for each state. It fails closed on mismatches. In this bounded exercise a rule table could solve the entire task by itself. The learning objective is to observe and evaluate model proposals before granting execution rights.

## Try a failure

1. Run a return on MK-104 and reject the draft. No draft is created.
2. Allow the draft and run MK-227 instead. Its return window has closed. The request goes to a person.
3. Choose shipping and set the score threshold to 90%. The tracking proposal scores about 68% under the deployment template. Execution stops.
4. Disable order lookup. Compare the twenty-case matrix with the default agent.

## Reproduce

Use Node 22. Install dependencies with `npm ci`. Run `npm run dev`, `npm test`, `npm run build` and `npm run browser` with Chrome installed. GitHub Actions verifies the exported artifact and browser behavior before deploying dist. CI does not retrain the model.

For live local inference, use a Python virtual environment with the packages in [requirements.txt](requirements.txt). The first call downloads the pinned model from Hugging Face. Set PYTHON to the interpreter path if Python is not on PATH.

```sh
python -m pip install -r requirements.txt
node agent.mjs check
node agent.mjs shipping MK-318
node agent.mjs return MK-104
node agent.mjs repair MK-227 izlek-run.json
```

The optional final file is an exported trace or configuration. The command-line task overrides its goal. Run `python train.py` to replace the adapter and score table, then `node agent.mjs check` to check consistency. Performance can vary by environment.

## Results and limits

The frozen base has 134,515,008 parameters. A rank-six update trains 3,498 parameters on seven output rows. Training uses 224 synthetic examples, validation 56, testing 56. On two unseen English templates, top-1 tool accuracy changed from 3/56 to 54/56. Both errors occurred on return requests after lookup. The starter model receives arbitrary letter labels without demonstrations, so its score is a weak reference. The data repeats the same goal/state pairs. This measures template transfer only. See [method and failed cases](docs/architecture.md).

On the release run the live model matched all 28 cached top actions. The browser is bilingual, while internal prompts are English. No unstructured customer text is processed. The scores are not calibrated. No external order, refund or support system is connected.

[SmolLM2 model card and license](https://huggingface.co/HuggingFaceTB/SmolLM2-135M) · [LoRA paper](https://arxiv.org/abs/2106.09685) · [Agent design guidance](https://www.anthropic.com/research/building-effective-agents). The application code uses the [MIT license](LICENSE). Base weights are not included.

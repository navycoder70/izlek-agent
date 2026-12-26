"""Train a low-rank update on seven selected output rows of a frozen causal LM."""
import json
from pathlib import Path
from itertools import product

import torch
from transformers import AutoTokenizer, AutoModelForCausalLM

MODEL = "HuggingFaceTB/SmolLM2-135M"
REV = "93efa2f097d58c2a74874c7e644dbc9b0cee75a2"
INTENTS = ["shipping", "return", "invoice", "repair"]
TOOLS = ["lookup", "track", "policy", "invoice", "draft", "reply", "escalate"]
NEXT = dict(zip(INTENTS, ["track", "policy", "invoice", "policy"]))
FIXED = {"new": "lookup", "missing": "escalate", "eligible": "draft", "blocked": "escalate", "retrieved": "reply", "drafted": "reply"}
PAIRS = [(goal, state, NEXT[goal] if state == "found" else FIXED[state])
         for goal, state in product(INTENTS, [*FIXED, "found"])]
TRAIN = [
    "Request {0}. State {1}",
    "Ticket: {0} | status: {1}",
    "Goal {0}, last result {1}",
    "For {0} with status {1}",
    "Task={0} state: {1}",
    "Order desk: {0} / {1}",
    "Intent {0}. Observed {1}",
    "{0} -> {1}",
]
DEV = ["Handle {0}. Current status is {1}", "Case [{0}] result: {1}"]
TEST = ["Customer asked about {0}. The order service reports {1}", "Desk query {0}. Latest event {1}"]
DEPLOY = ["Agent job: {0}. Observation: {1}"]


def dataset(templates):
    rows = [(fmt.format(g, s), TOOLS.index(a)) for fmt in templates for g, s, a in PAIRS]
    return [r[0] for r in rows], torch.tensor([r[1] for r in rows])


def main():
    torch.set_num_threads(4)
    torch.manual_seed(53)
    tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REV)
    tokenizer.pad_token = tokenizer.eos_token
    tokenizer.padding_side = "left"
    base = AutoModelForCausalLM.from_pretrained(MODEL, revision=REV, use_safetensors=True)
    base.requires_grad_(False).eval()
    labels = [tokenizer.encode(" " + c, add_special_tokens=False) for c in "ABCDEFG"]
    assert all(len(ids) == 1 for ids in labels)
    ids = [r[0] for r in labels]
    weight = base.get_output_embeddings().weight[ids].detach().clone()
    print("Frozen parameters", sum(p.numel() for p in base.parameters()), flush=True)

    @torch.no_grad()
    def features(texts):
        chunks = []
        for i in range(0, len(texts), 16):
            inputs = tokenizer(texts[i:i+16], padding=True, return_tensors="pt")
            hidden = base.base_model(**inputs, use_cache=False).last_hidden_state
            chunks.append(hidden[:, -1, :].clone())
        return torch.cat(chunks)

    train, y = dataset(TRAIN)
    dev, vy = dataset(DEV)
    test, ty = dataset(TEST)
    assert not (set(train) & set(test) or set(train) & set(dev) or set(dev) & set(test))
    x, v, z = map(features, (train, dev, test))
    deploy = features(dataset(DEPLOY)[0])
    rank = 6
    A = torch.nn.Parameter(torch.randn(rank, x.shape[-1]) * 0.01)
    B = torch.nn.Parameter(torch.zeros(len(ids), rank))
    opt = torch.optim.AdamW([A, B], lr=0.007)
    loss = torch.nn.CrossEntropyLoss()
    history = []
    best = float("inf")

    def predict(h):
        return h @ (weight + B @ A).T

    for epoch in range(401):
        opt.zero_grad()
        train_loss = loss(predict(x), y)
        if epoch % 10 == 0:
            with torch.no_grad():
                score = loss(predict(v), vy).item()
                history.append([epoch, round(train_loss.item(), 5), round(score, 5)])
                objective = score + train_loss.item()
                if objective < best:
                    best, best_epoch = objective, epoch
                    saved = [p.detach().clone() for p in (A, B)]
        train_loss.backward()
        opt.step()
    with torch.no_grad():
        A.copy_(saved[0])
        B.copy_(saved[1])
        top = predict(z).argmax(1)
        baseline = (z @ weight.T).argmax(1)
        probs = predict(deploy).softmax(1)
        policy = {g + "/" + s: [round(float(n), 8) for n in p]
                  for (g, s, _), p in zip(PAIRS, probs)}
        mistakes = [{"prompt": q, "expected": TOOLS[a], "predicted": TOOLS[b]}
                    for q, a, b in zip(test, ty.tolist(), top.tolist()) if a != b]
        report = dict(model=MODEL, revision=REV, rank=rank, tokens=ids, tools=TOOLS,
                      deployPrompt=DEPLOY[0], trainable=A.numel()+B.numel(), train=len(y), dev=len(vy),
                      test=len(ty), before=int((baseline == ty).sum()), after=int((top == ty).sum()),
                      fixtureCorrect=int((probs.argmax(1) == dataset(DEPLOY)[1]).sum()),
                      bestEpoch=best_epoch, history=history, errors=mistakes, policy=policy)
        Path("src/policy.json").write_text(json.dumps(report, indent=2)+"\n", encoding="utf8")
        Path("docs/adapter.json").write_text(json.dumps({"A": A.tolist(), "B": B.tolist(), "revision": REV, "tokens": ids}), encoding="utf8")
        print({k: n for k, n in report.items() if k not in ("policy","history","errors")})


if __name__ == "__main__":
    main()

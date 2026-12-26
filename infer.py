"""JSON-lines model worker. It emits class scores and never calls tools."""
import json
import sys
from pathlib import Path

import torch
from transformers import AutoTokenizer, AutoModelForCausalLM

torch.set_num_threads(4)
report = json.loads(Path('src/policy.json').read_text(encoding='utf8'))
adapter = json.loads(Path('docs/adapter.json').read_text(encoding='utf8'))
assert adapter['revision'] == report['revision'] and adapter['tokens'] == report['tokens']
model_id = "HuggingFaceTB/SmolLM2-135M"
rev = "93efa2f097d58c2a74874c7e644dbc9b0cee75a2"
assert adapter['revision'] == rev
tok = AutoTokenizer.from_pretrained(model_id, revision=rev)
lm = AutoModelForCausalLM.from_pretrained(model_id, revision=rev, use_safetensors=True).eval()
with torch.no_grad():
    W = lm.get_output_embeddings().weight[adapter['tokens']] + torch.tensor(adapter['B']) @ torch.tensor(adapter['A'])
    for line in sys.stdin:
        key = json.loads(line)
        if key not in report['policy']:
            raise ValueError("Unknown state")
        prompt = report['deployPrompt'].format(*key.split('/'))
        hidden = lm.base_model(**tok(prompt, return_tensors='pt'), use_cache=False).last_hidden_state[0, -1]
        probs = (W @ hidden).softmax(0)
        print(json.dumps(probs.tolist()), flush=True)

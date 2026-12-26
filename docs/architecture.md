# Model and controller

```mermaid
flowchart LR
    Ticket --> State
    State --> Scores[Live model or exported scores]
    Scores --> Check[Tool identity, allowed transition, permission and threshold]
    Check -->|blocked| Stop
    Check -->|draft| Approval
    Approval -->|yes| Sandbox
    Check -->|read| Sandbox
    Sandbox --> State
```

## Experiment design

[train.py](../train.py) loads a single pinned model revision in evaluation mode. It freezes the transformer and computes the final hidden vector once per prompt. Output labels A to G are mapped to lookup, tracking, policy, invoice, draft, reply and escalation in that order. The seven logits use the original selected rows W plus a rank-six update B A. Unlike attention-layer tuning this adapts only seven output rows. The update is stored apart from the tied embeddings. The vocabulary and all other rows are unchanged.

A first prototype used a variable action suffix at the end of each template. It achieved 29/56 on its exploratory set and 17/28 on its deployment format. After inspecting that failure, I moved the state to the final position, changed optimization settings and reserved two new test templates. These are different splits, so 29 and 54 are not a controlled comparison. The released baseline and adapted scores use identical final inputs.

The final split covers four goals and seven states. Eight training, two validation and two test templates each cover all 28 combinations, including combinations the sandbox never reaches. Training minimizes cross entropy with AdamW. Checkpoints are compared every ten updates by the sum of training and validation loss. Epoch 80 was selected. The two failures predicted tracking and invoicing instead of checking the return policy. The controller would reject those transitions. Model selection never reads the final test loss.

## Deployment

The score table uses another template. [infer.py](../infer.py) applies the saved update for local execution. [agent.mjs](../agent.mjs) compares the live predictions with the table or invokes the shared controller. On this CPU run all 28 top actions matched, with maximum absolute score difference below 0.000003. Softmax covers only seven labels. High scores may still be wrong.

The browser reads no free-text command from the model. Tool identifiers and state transitions are defined in [runtime.js](../src/runtime.js). The only editable free text is the display name. Approval is mandatory for creating an in-memory draft. The twenty browser cases cover four tasks across five orders. They test workflow behavior, separate from the template experiment. This demo does not provide production authentication, persistent approvals or access to real customers.

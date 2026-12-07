# Host casting and delivery

The host setting points to a stable character ID. Each of the five reaction keys identifies a fixed event. Its enabled flag and operator instruction are independent. Changing hosts reuses those definitions. Legacy profiles start with no host and no enabled reactions.

Admission pins the host or explicitly named speaker before provider work begins. An unaddressed speech request retains its full input for cast selection. Only a direct character reply can read or advance dialogue memory. The model selects a catalog emotion, and the application resolves its portrait, voice and delivery. A character preview runs through the private preview endpoint.

Greeting admission inserts a job and its viewer/session reservation in one SQLite transaction. Moderation retains the claim. Dispatch requires that the job still owns the claim and that its session is open. The dispatch transition marks success durably. Other terminal transitions release pending claims. Successful claims survive queue cleanup. A viewer merge preserves a successful claim over a pending one and checks ownership again before dispatch.

The existing messages dock and admin queue use the same revision-checked moderation actions. Ordinary chat remains visible while an automatic greeting is pending. Legacy character bindings and alert media remain available for migration and export.

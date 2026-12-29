---
description: We want to create the foundation of our movement system. This system is combination of multiple components working with each other to enable different type of movements. This system should be designed to be a modular system and allow for adding and removing different types of movement. For example, I can add or remove Jump from the system, I can add or remove Vaulting from the system, etc. Please note that as part of this feature we are NOT implementing any gameplay move type, we are only creating the scaffolding and infrastructure.
---

## Tasks

- Create a placeholder player actore made out of a capsule and have it spawned on the scene by default.
- Create the Movement System code components that would enable the player to move in the scene.
- Create the structure to be able to support different types of movement. The types are not known at the moment and our system should be agnostic of movement types.
- Create the first movement type which is the move on ground movement.
- This movement enables the player to move on the ground across the xy axis. It also enables the player to turn to its left and right around the z axis.
- The move on ground movement type should have tunable data for movement and turn speed.
- Movement system should be added to the player actor. With the move on ground movement type added to the player actor.
- When the move on ground is added to the player actor, we can launch the default level and move around on the floor with the player asset.


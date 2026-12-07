### Changed

- The Plains draws a moving field without React: walking, monsters wandering and the camera following you slide the field on the UI thread, so standing still the field no longer redraws 60 times a second and walking or fighting redraws only your own fighter. Grass, clouds, butterflies, birds, the quest mark, the minimap and the skill cooldown sweeps animate the same way. Nothing looks or plays differently; it should use less battery.

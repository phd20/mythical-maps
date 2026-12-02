## ADDED Requirements

### Requirement: Map scale
A map MAY have a `scale` object with a non-empty string `unit` and a positive, finite number `perPixel`, meaning one image pixel covers `perPixel` of `unit`. It SHALL be omitted when no scale is set. The system SHALL serialize `scale` after `image` and before `viewport`, and a map without a scale SHALL serialize exactly as before. The map version SHALL stay 1.

#### Scenario: Valid scale
- **WHEN** a file has `"scale": { "unit": "mi", "perPixel": 0.05 }`
- **THEN** it loads, and the value is kept on save in canonical position

#### Scenario: Invalid scale
- **WHEN** `perPixel` is zero, negative, not a number, or `unit` is empty
- **THEN** validation fails with an error naming `scale.perPixel` or `scale.unit`

#### Scenario: No scale
- **WHEN** a map has no `scale` and is loaded and saved with no edits
- **THEN** the file contents are unchanged if they were already in canonical form

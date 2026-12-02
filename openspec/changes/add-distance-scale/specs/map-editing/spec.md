## ADDED Requirements

### Requirement: Measure distances
The toolbar SHALL have a Measure mode. In it, each click on the map SHALL add a point to a route, and the system SHALL show the length of the last segment and the total. The route SHALL NOT be saved, SHALL NOT create or change any feature, and SHALL NOT enter the undo history. Backspace SHALL remove the last point, Enter or a double-click SHALL end the route, and Escape SHALL clear it. Leaving the mode SHALL clear the route. Measuring SHALL work while the view is locked. Lengths SHALL be shown in the map's unit when it has a scale, and in image pixels, with a prompt to set a scale, when it does not.

#### Scenario: Measure with a scale
- **WHEN** the map's scale is 0.05 mi per pixel and the user clicks two points 200 pixels apart in Measure mode
- **THEN** the readout shows 10 mi for the segment and for the total

#### Scenario: Several segments
- **WHEN** the user clicks three points
- **THEN** the readout shows the last segment and the sum of both segments

#### Scenario: No scale
- **WHEN** the map has no scale and the user measures a route
- **THEN** the readout is in pixels and offers to set a scale

#### Scenario: Nothing is written
- **WHEN** the user measures a route and leaves the mode
- **THEN** the route is gone, the file is not modified, and undo has nothing new to undo

#### Scenario: Locked
- **WHEN** the view is locked and the user measures a route
- **THEN** the route is measured as usual

### Requirement: Set the map scale
The system SHALL let the user set the scale by choosing two points on the map and entering the real distance between them and a unit, or by entering the real width of the whole map and a unit. It SHALL also let the user clear the scale. Each of these SHALL be a single undoable edit saved to the file, and SHALL be refused while the view is locked.

#### Scenario: Calibrate from two points
- **WHEN** the user picks two points 400 pixels apart and enters 20 and "mi"
- **THEN** the map's scale becomes 0.05 mi per pixel, the file is saved, and measuring now reports miles

#### Scenario: Set from map width
- **WHEN** the image is 8000 pixels wide and the user enters a width of 400 and "km"
- **THEN** the scale becomes 0.05 km per pixel

#### Scenario: Invalid distance
- **WHEN** the user enters zero, a negative number or text, or the two points are the same point
- **THEN** no change is made and the dialog says what is wrong

#### Scenario: Undo
- **WHEN** the user sets the scale and then presses Mod+Z
- **THEN** the previous scale (or none) is restored and saved

#### Scenario: Locked
- **WHEN** the view is locked and the user tries to set or clear the scale
- **THEN** the scale does not change and the file is not modified

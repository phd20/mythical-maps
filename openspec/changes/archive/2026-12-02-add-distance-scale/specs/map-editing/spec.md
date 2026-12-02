## ADDED Requirements

### Requirement: Measure distances
The toolbar SHALL have a Measure mode. A panel SHALL hang from the toolbar while the mode is chosen, and SHALL hold the readout and the scale actions. In the mode, each click on the map SHALL add a point to a route, and the system SHALL show the length of the last segment and the total in the map's unit. A click on a pin or shape SHALL reach the map like any other click. The route SHALL NOT be saved, SHALL NOT create or change any feature, and SHALL NOT enter the undo history. Backspace SHALL remove the last point, Enter or a double-click SHALL end the route, and Escape SHALL clear it. Leaving the mode SHALL clear the route. Measuring SHALL work while the view is locked. A map without a scale SHALL NOT be measured: choosing the mode on an unlocked map without a scale SHALL start setting the scale, and on a locked one the panel SHALL say that a scale is missing and that the map must be unlocked to set one.

#### Scenario: Measure with a scale
- **WHEN** the map's scale is 0.05 mi per pixel and the user clicks two points 200 pixels apart in Measure mode
- **THEN** the readout shows 10 mi for the segment and for the total

#### Scenario: Several segments
- **WHEN** the user clicks three points
- **THEN** the readout shows the last segment and the sum of both segments

#### Scenario: Pin to pin
- **WHEN** the user clicks a pin in Measure mode
- **THEN** a point is added at that spot and the pin is neither selected nor opened

#### Scenario: No scale
- **WHEN** the map has no scale and the user chooses Measure on an unlocked map
- **THEN** the panel asks for two points a known distance apart, and clicks add no route points

#### Scenario: No scale on a locked map
- **WHEN** the map has no scale and is locked and the user chooses Measure
- **THEN** the panel says a scale is needed and the map must be unlocked to set one, and clicks add no route points

#### Scenario: Nothing is written
- **WHEN** the user measures a route and leaves the mode
- **THEN** the route is gone, the file is not modified, and undo has nothing new to undo

#### Scenario: Locked
- **WHEN** the view is locked and the user measures a route on a map that has a scale
- **THEN** the route is measured as usual

### Requirement: Set the map scale
The system SHALL let the user set the scale by choosing two points on the map and entering the real distance between them and a unit, or by entering the real width of the whole map and a unit. It SHALL also let the user clear the scale. Each of these SHALL be a single undoable edit saved to the file, and SHALL be refused while the view is locked. While the view is locked the buttons that set, change or clear the scale SHALL be shown disabled, with the reason as hover text, and SHALL be enabled again when the view is unlocked.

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
- **WHEN** the view is locked
- **THEN** the Set scale, Change scale, Clear scale and map-width buttons are disabled, the **Set map scale** command is refused with the locked notice, and the scale and the file do not change

#### Scenario: Locked part-way
- **WHEN** the user locks the view while picking the two points
- **THEN** the picking ends and the buttons are disabled

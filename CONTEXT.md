# Form City

Form City turns the results of a survey into a city that people explore. These are the words that the project uses.

## The city

**City**:
One dataset.
_Avoid_: map, world (the world is the city and everything around it)

**District**:
One section of the survey.
_Avoid_: zone, neighborhood

**Building**:
One question, with all its answers.
_Avoid_: tower (a tower is one model of an answer)

**Answer**:
One answer option of a question. It is one body with floors, on the site of its building.
_Avoid_: unit, option, in text for users

**Floor**:
The step of the global scale. All answers in a city use the same value for one floor.
_Avoid_: level, story

**Site**:
The paved ground under one building. The question size may change it. It never carries a value.
_Avoid_: podium, base

## The look

**Family**:
The group of models for one question kind, such as residential for single choice.
_Avoid_: type, category

**Model**:
The shape of one answer, picked by its family and its floors, such as "house".
_Avoid_: archetype (that is the older name, for the question size)

**Decoration**:
Anything that carries no data: trees, lamps, benches, cars, and animals.
_Avoid_: props, filler

## Moving through it

**Overview**:
The camera that looks at the city from outside.
_Avoid_: orbit mode, in text for users

**Lobby**:
The first room inside a building. It shows the question.

**Floor of an answer**:
The place of one answer inside a building. The lift goes there from the lobby.

## Life

**Person**:
A figure that stands for a fixed number of responses. The legend states the number.
_Avoid_: agent, citizen, user

## Sharing

**City file**:
A file that ends in `.formcity`. A person sends it, and it opens as the same city.
_Avoid_: export, snapshot, in text for users

**Results only**:
A city file with counts and shares, and with no answer of one person.
_Avoid_: anonymous file (nobody can promise that)

**View**:
What the sender had on the screen: the open question, the camera, and day or night.
_Avoid_: state, scene

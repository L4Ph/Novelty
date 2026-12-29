//! How things move under a finger, by what Apple published of iOS: "Designing Fluid Interfaces"
//! (WWDC18, 803) and "Animate with springs" (WWDC23, 10158).

use nsh_core::prelude::*;
use std::f64::consts::PI;

/// In ms, when what a spring moves is as good as there.
const LANDING: f64 = 400.0;
/// Faster than this, in points per second, a finger turns the page from wherever it is.
const FLICK: f64 = 300.0;

/// How a value is pulled to where it goes.
#[derive(Clone, Copy, Debug, PartialEq, JsObject)]
pub struct Pull {
    pub stiffness: f64,
    pub damping: f64,
}

/// A spring by how long it takes, in seconds, and how much it is held back: at 1 it stops where it
/// goes to, below it swings past.
fn spring(response: f64, damping: f64) -> Pull {
    Pull {
        stiffness: (2.0 * PI / response).powi(2),
        damping: 4.0 * PI * damping / response,
    }
}

/// How things move under a finger.
#[module]
pub struct Motion;

#[module(flat)]
impl Motion {
    /// In ms, when what a spring moves is as good as there.
    pub const LANDING: f64 = LANDING;

    /// After a press, which has no speed to go on with: nothing swings past.
    #[must_use]
    pub fn pressed_spring() -> Pull {
        spring(LANDING / 1000.0, 1.0)
    }

    /// After a throw: one that stops dead feels broken.
    #[must_use]
    pub fn thrown_spring() -> Pull {
        spring(LANDING / 1000.0, 0.8)
    }

    /// How far a throw goes on, at so many points per second: as far as a scroll view would coast.
    #[must_use]
    pub fn projected(velocity: f64) -> f64 {
        const KEPT: f64 = 0.998;
        velocity / 1000.0 * KEPT / (1.0 - KEPT)
    }

    /// How far past an end things follow a finger that is `past` it: less and less, never a wall.
    #[must_use]
    pub fn yielding(past: f64) -> f64 {
        1.0 - 1.0 / past.mul_add(0.55, 1.0)
    }

    /// What a finger leaves a page for: the next one the way it was flicked, from where it is, else the
    /// nearest. One that pulled a page in and flicks it back is on the page it came from again.
    #[must_use]
    pub fn turned_to(from: f64, at: f64, velocity: f64) -> f64 {
        let to = if velocity.abs() <= FLICK {
            (at + 0.5).floor()
        } else if velocity > 0.0 {
            at.ceil() - 1.0
        } else {
            at.floor() + 1.0
        };
        to.clamp(from - 1.0, from + 1.0)
    }

    /// How long a finger must be still to have stopped on purpose, in ms, after it was as fast as
    /// `speed` in points per second. A hand that stops short means it; a slow one may only be slow.
    #[must_use]
    pub const fn rest_after(speed: f64) -> f64 {
        speed.mul_add(-0.4, 320.0).max(120.0)
    }
}

#[cfg(test)]
mod tests {
    use super::Motion;

    fn turned(from: i32, at: f64, velocity: f64) -> String {
        Motion::turned_to(from.into(), at, velocity).to_string()
    }

    #[test]
    fn a_finger_is_followed_by_how_it_moves() {
        assert_eq!(
            [
                turned(5, 5.4, 0.0),
                turned(5, 5.6, 0.0),
                turned(5, 4.4, -100.0)
            ],
            ["5", "6", "4"]
        );
        // A flick up or to the left is to the next.
        assert_eq!(
            [
                turned(5, 5.1, -900.0),
                turned(5, 4.9, 900.0),
                turned(5, 5.0, 900.0)
            ],
            ["6", "4", "4"]
        );
        // Pulled in and flicked back: neither page beside it.
        assert_eq!([turned(5, 5.4, 900.0), turned(5, 4.6, -900.0)], ["5", "5"]);
        // As far as a scroll view of iOS coasts: about half of what a second would take it.
        assert_eq!(Motion::projected(1000.0).round().to_string(), "499");
        // Always a little further, and never as far as the finger.
        assert!(Motion::yielding(0.0).abs() < f64::EPSILON);
        assert!(Motion::yielding(1.0) > Motion::yielding(0.5) && Motion::yielding(1.0) < 0.5);
        // The harder it stops, the sooner it is known to have.
        assert_eq!(
            [0.0, 200.0, 2000.0].map(|speed| Motion::rest_after(speed).to_string()),
            ["320", "240", "120"]
        );
    }
}

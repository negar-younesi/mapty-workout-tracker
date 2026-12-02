"use strict";

// ============================================
// DOM ELEMENTS
// ============================================

const form = document.querySelector(".form");
const containerWorkouts = document.querySelector(".workouts");

const inputType = document.querySelector(".form__input--type");
const inputDistance = document.querySelector(".form__input--distance");
const inputDuration = document.querySelector(".form__input--duration");
const inputCadence = document.querySelector(".form__input--cadence");
const inputElevation = document.querySelector(".form__input--elevation");

const cadenceRow = document.querySelector(".form__row--cadence");
const elevationRow = document.querySelector(".form__row--elevation");

const formError = document.querySelector(".form__error");
const cancelButton = document.querySelector(".form__cancel");
const clearAllButton = document.querySelector(".clear-all");

const emptyState = document.querySelector("#empty-state");

const totalWorkoutsEl = document.querySelector("#total-workouts");
const totalDistanceEl = document.querySelector("#total-distance");
const totalDurationEl = document.querySelector("#total-duration");
const averageSpeedEl = document.querySelector("#average-speed");
const workoutCountEl = document.querySelector("#workout-count");

// ============================================
// WORKOUT CLASSES
// ============================================

class Workout {
  date = new Date();
  id = crypto.randomUUID();
  clicks = 0;

  constructor(coords, distance, duration) {
    this.coords = coords;
    this.distance = distance;
    this.duration = duration;
  }

  _setDescription() {
    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];

    this.description = `${
      this.type[0].toUpperCase() + this.type.slice(1)
    } on ${months[this.date.getMonth()]} ${this.date.getDate()}`;
  }

  click() {
    this.clicks++;
  }
}

class Running extends Workout {
  type = "running";

  constructor(coords, distance, duration, cadence) {
    super(coords, distance, duration);

    this.cadence = cadence;
    this.calcPace();
    this._setDescription();
  }

  calcPace() {
    this.pace = this.duration / this.distance;
    return this.pace;
  }
}

class Cycling extends Workout {
  type = "cycling";

  constructor(coords, distance, duration, elevationGain) {
    super(coords, distance, duration);

    this.elevationGain = elevationGain;
    this.calcSpeed();
    this._setDescription();
  }

  calcSpeed() {
    this.speed = this.distance / (this.duration / 60);
    return this.speed;
  }
}

// ============================================
// APPLICATION
// ============================================

class App {
  #map;
  #mapZoomLevel = 13;
  #mapEvent;
  #workouts = [];
  #markers = new Map();

  constructor() {
    this._getLocalStorage();
    this._attachEvents();
    this._updateStats();
    this._renderWorkouts();

    this._getPosition();
  }

  // ==========================================
  // EVENT LISTENERS
  // ==========================================

  _attachEvents() {
    form.addEventListener("submit", this._newWorkout.bind(this));

    inputType.addEventListener("change", this._toggleElevationField.bind(this));

    containerWorkouts.addEventListener(
      "click",
      this._handleWorkoutClick.bind(this),
    );

    cancelButton.addEventListener("click", this._hideForm.bind(this));

    clearAllButton.addEventListener("click", this._clearAllWorkouts.bind(this));
  }

  // ==========================================
  // GEOLOCATION
  // ==========================================

  _getPosition() {
    if (!navigator.geolocation) {
      this._loadMap([20, 0], 2);
      this._showError("Geolocation is not supported by your browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;

        this._loadMap([latitude, longitude], this.#mapZoomLevel);
      },
      (error) => {
        console.error("Geolocation error:", error.message);

        this._loadMap([20, 0], 2);

        this._showError(
          "Location access denied. You can still select a location manually on the map.",
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  }

  _loadMap(coords, zoom) {
    if (this.#map) return;

    this.#map = L.map("map").setView(coords, zoom);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(this.#map);

    this.#map.on("click", this._showForm.bind(this));

    this._workouts.forEach((workout) => {
      this._renderWorkoutMarker(workout);
    });
  }

  // ==========================================
  // SHOW AND HIDE FORM
  // ==========================================

  _showForm(mapEvent) {
    this.#mapEvent = mapEvent;

    form.classList.remove("hidden");

    formError.textContent = "";

    inputDistance.focus();
  }

  _hideForm() {
    form.reset();

    form.classList.add("hidden");

    formError.textContent = "";

    this.#mapEvent = undefined;

    this._toggleElevationField();
  }

  _toggleElevationField() {
    const isRunning = inputType.value === "running";

    cadenceRow.classList.toggle("hidden", !isRunning);
    elevationRow.classList.toggle("hidden", isRunning);
  }

  _showError(message) {
    formError.textContent = message;
  }

  // ==========================================
  // VALIDATION
  // ==========================================

  _validateInputs(distance, duration, cadence, elevation) {
    if (
      !Number.isFinite(distance) ||
      !Number.isFinite(duration) ||
      distance <= 0 ||
      duration <= 0
    ) {
      return "Distance and duration must be positive numbers.";
    }

    if (inputType.value === "running") {
      if (!Number.isFinite(cadence) || cadence <= 0) {
        return "Cadence must be a positive number.";
      }

      if (distance / duration > 1) {
        return "Running speed seems unrealistic. Please check your inputs.";
      }
    }

    if (inputType.value === "cycling") {
      if (!Number.isFinite(elevation) || elevation < 0) {
        return "Elevation must be zero or a positive number.";
      }

      if (distance / (duration / 60) > 150) {
        return "Cycling speed seems unrealistic. Please check your inputs.";
      }
    }

    if (distance > 1000 || duration > 1440) {
      return "Please enter realistic distance and duration values.";
    }

    return null;
  }

  // ==========================================
  // CREATE NEW WORKOUT
  // ==========================================

  _newWorkout(event) {
    event.preventDefault();

    if (!this.#mapEvent) {
      this._showError("Please select a location on the map first.");
      return;
    }

    const type = inputType.value;

    const distance = Number(inputDistance.value);
    const duration = Number(inputDuration.value);
    const cadence = Number(inputCadence.value);
    const elevation = Number(inputElevation.value);

    const error = this._validateInputs(distance, duration, cadence, elevation);

    if (error) {
      this._showError(error);
      return;
    }

    const { lat, lng } = this.#mapEvent.latlng;

    let workout;

    if (type === "running") {
      workout = new Running([lat, lng], distance, duration, cadence);
    } else {
      workout = new Cycling([lat, lng], distance, duration, elevation);
    }

    this.#workouts.push(workout);

    this._renderWorkout(workout);

    this._renderWorkoutMarker(workout);

    this._updateStats();

    this._setLocalStorage();

    this._hideForm();
  }

  // ==========================================
  // RENDER WORKOUT CARD
  // ==========================================

  _renderWorkout(workout) {
    const html = `
      <li class="workout workout--${workout.type}"
          data-id="${workout.id}"
          tabindex="0">

        <h2 class="workout__title">
          ${workout.description}
        </h2>

        <button
          type="button"
          class="workout__delete"
          aria-label="Delete workout"
          title="Delete workout"
        >×</button>

        <div class="workout__details">
          <span class="workout__icon">
            ${workout.type === "running" ? "🏃" : "🚴"}
          </span>
          <span class="workout__value">${workout.distance}</span>
          <span class="workout__unit">km</span>
        </div>

        <div class="workout__details">
          <span class="workout__icon">⏱️</span>
          <span class="workout__value">${workout.duration}</span>
          <span class="workout__unit">min</span>
        </div>

        ${
          workout.type === "running"
            ? `
              <div class="workout__details">
                <span class="workout__icon">⚡</span>
                <span class="workout__value">${workout.pace.toFixed(1)}</span>
                <span class="workout__unit">min/km</span>
              </div>

              <div class="workout__details">
                <span class="workout__icon">🦶</span>
                <span class="workout__value">${workout.cadence}</span>
                <span class="workout__unit">spm</span>
              </div>
            `
            : `
              <div class="workout__details">
                <span class="workout__icon">⚡</span>
                <span class="workout__value">${workout.speed.toFixed(1)}</span>
                <span class="workout__unit">km/h</span>
              </div>

              <div class="workout__details">
                <span class="workout__icon">⛰️</span>
                <span class="workout__value">${workout.elevationGain}</span>
                <span class="workout__unit">m</span>
              </div>
            `
        }

      </li>
    `;

    containerWorkouts.insertAdjacentHTML("beforeend", html);

    this._updateEmptyState();
  }

  // ==========================================
  // RENDER MAP MARKER
  // ==========================================

  _renderWorkoutMarker(workout) {
    if (!this.#map) return;

    const marker = L.marker(workout.coords)
      .addTo(this.#map)
      .bindPopup(
        L.popup({
          maxWidth: 250,
          minWidth: 120,
          autoClose: false,
          closeOnClick: false,
          className: `${workout.type}-popup`,
        }),
      )
      .setPopupContent(
        `${workout.type === "running" ? "🏃" : "🚴"} ${workout.description}`,
      );

    this.#markers.set(workout.id, marker);
  }

  // ==========================================
  // WORKOUT CLICK AND DELETE
  // ==========================================

  _handleWorkoutClick(event) {
    const deleteButton = event.target.closest(".workout__delete");

    const workoutElement = event.target.closest(".workout");

    if (!workoutElement) return;

    const workoutId = workoutElement.dataset.id;

    if (deleteButton) {
      event.stopPropagation();

      this._deleteWorkout(workoutId);
      return;
    }

    this._moveToPopup(workoutId);
  }

  _moveToPopup(workoutId) {
    if (!this.#map) return;

    const workout = this.#workouts.find((item) => item.id === workoutId);

    if (!workout) return;

    this.#map.setView(workout.coords, this.#mapZoomLevel, {
      animate: true,
      pan: {
        duration: 1,
      },
    });

    const marker = this.#markers.get(workoutId);

    marker?.openPopup();

    workout.click();
  }

  _deleteWorkout(workoutId) {
    const workoutExists = this.#workouts.some(
      (workout) => workout.id === workoutId,
    );

    if (!workoutExists) return;

    this.#workouts = this.#workouts.filter(
      (workout) => workout.id !== workoutId,
    );

    const marker = this.#markers.get(workoutId);

    if (marker && this.#map) {
      this.#map.removeLayer(marker);
    }

    this.#markers.delete(workoutId);

    const workoutElement = containerWorkouts.querySelector(
      `[data-id="${CSS.escape(workoutId)}"]`,
    );

    workoutElement?.remove();

    this._updateStats();

    this._setLocalStorage();

    this._updateEmptyState();
  }

  // ==========================================
  // STATISTICS
  // ==========================================

  _updateStats() {
    const totalWorkouts = this.#workouts.length;

    const totalDistance = this.#workouts.reduce(
      (sum, workout) => sum + workout.distance,
      0,
    );

    const totalDuration = this.#workouts.reduce(
      (sum, workout) => sum + workout.duration,
      0,
    );

    const averageSpeed =
      totalDuration > 0 ? totalDistance / (totalDuration / 60) : 0;

    totalWorkoutsEl.textContent = totalWorkouts;

    totalDistanceEl.textContent = `${totalDistance.toFixed(1)} km`;

    totalDurationEl.textContent = `${totalDuration.toFixed(0)} min`;

    averageSpeedEl.textContent = `${averageSpeed.toFixed(1)} km/h`;

    workoutCountEl.textContent = `${totalWorkouts} activities`;
  }

  _updateEmptyState() {
    emptyState.classList.toggle("hidden", this.#workouts.length > 0);
  }

  // ==========================================
  // LOCAL STORAGE
  // ==========================================

  _setLocalStorage() {
    try {
      localStorage.setItem("workouts", JSON.stringify(this.#workouts));
    } catch (error) {
      console.error("Could not save workouts:", error);

      this._showError("Unable to save workouts. Check your browser storage.");
    }
  }

  _getLocalStorage() {
    try {
      const data = JSON.parse(localStorage.getItem("workouts"));

      if (!Array.isArray(data)) return;

      this.#workouts = data
        .map((item) => {
          if (
            !item ||
            !["running", "cycling"].includes(item.type) ||
            !Array.isArray(item.coords) ||
            item.coords.length !== 2 ||
            !item.coords.every(Number.isFinite) ||
            item.coords[0] < -90 ||
            item.coords[0] > 90 ||
            item.coords[1] < -180 ||
            item.coords[1] > 180 ||
            !Number.isFinite(item.distance) ||
            !Number.isFinite(item.duration) ||
            item.distance <= 0 ||
            item.duration <= 0
          ) {
            return null;
          }

          let workout;

          if (item.type === "running") {
            if (!Number.isFinite(item.cadence) || item.cadence <= 0) {
              return null;
            }

            workout = new Running(
              item.coords,
              item.distance,
              item.duration,
              item.cadence,
            );
          } else {
            if (
              !Number.isFinite(item.elevationGain) ||
              item.elevationGain < 0
            ) {
              return null;
            }

            workout = new Cycling(
              item.coords,
              item.distance,
              item.duration,
              item.elevationGain,
            );
          }

          const savedDate = new Date(item.date);

          if (Number.isNaN(savedDate.getTime())) return null;

          workout.date = savedDate;
          workout._setDescription();

          workout.id =
            typeof item.id === "string" && item.id
              ? item.id
              : crypto.randomUUID();

          workout.clicks =
            Number.isInteger(item.clicks) && item.clicks >= 0 ? item.clicks : 0;

          return workout;
        })
        .filter(Boolean);
    } catch (error) {
      console.error("Could not load workouts:", error);

      this.#workouts = [];
    }
  }

  // ==========================================
  // CLEAR ALL WORKOUTS
  // ==========================================

  _clearAllWorkouts() {
    if (this.#workouts.length === 0) return;

    const confirmed = confirm("Are you sure you want to delete all workouts?");

    if (!confirmed) return;

    this.#workouts = [];

    this.#markers.forEach((marker) => {
      if (this.#map) {
        this.#map.removeLayer(marker);
      }
    });

    this.#markers.clear();

    containerWorkouts.innerHTML = "";

    this._updateStats();

    this._updateEmptyState();

    this._setLocalStorage();

    this._hideForm();
  }

  // ==========================================
  // RENDER ALL WORKOUTS
  // ==========================================

  _renderWorkouts() {
    containerWorkouts.innerHTML = "";

    this.#workouts.forEach((workout) => {
      this._renderWorkout(workout);
    });
  }
}

// ============================================
// START APPLICATION
// ============================================

const app = new App();

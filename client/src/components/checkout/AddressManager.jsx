import { useEffect, useState } from "react";
import { emptyAddress, formatAddress, getApiMessage } from "../../utils/checkout";

const addressFromSaved = (address) => ({
  ...emptyAddress,
  ...address,
  location: address.location || null,
});

export default function AddressManager({
  token,
  addresses,
  selectedAddress,
  onSelectAddress,
  onSaveAddress,
  onDeleteAddress,
  onSetDefault,
  loading,
}) {
  const [form, setForm] = useState(emptyAddress);
  const [editingId, setEditingId] = useState("");
  const [showForm, setShowForm] = useState(!addresses.length);
  const [saveForLater, setSaveForLater] = useState(false);
  const [formError, setFormError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!selectedAddress || editingId) return;
    setForm(addressFromSaved(selectedAddress));
    if (addresses.length && !form.name && !form.street) setShowForm(false);
  }, [selectedAddress, addresses.length, editingId]);

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: name === "phone" || name === "pincode" ? value.replace(/\D/g, "") : value }));
    setFormError("");
  };

  const useCurrentLocation = async () => {
    setLocationMessage("");
    if (!navigator.geolocation) {
      setLocationMessage("Location is unavailable in this browser. Enter the address manually.");
      return;
    }

    setLocating(true);
    setLocationMessage("Requesting your location…");
    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 60000,
        });
      });
      const { latitude, longitude } = position.coords;
      const response = await fetch(
        `/api/users/addresses/reverse-geocode?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const result = await getApiMessage(response, "Could not look up this location.");
      setForm((current) => ({
        ...current,
        house: result.house || current.house,
        street: result.street || current.street,
        landmark: result.landmark || current.landmark,
        city: result.city || current.city,
        state: result.state || current.state,
        pincode: result.pincode || current.pincode,
        location: { latitude, longitude },
      }));
      setLocationMessage(result.pincode
        ? "Location found. Review the address and confirm the PIN code."
        : "Location found, but no PIN code was returned. Enter it manually.");
    } catch (error) {
      if (error.code === 1) setLocationMessage("Location permission was denied. You can enter the address manually.");
      else if (error.code === 3) setLocationMessage("Location lookup timed out. Try again or enter the address manually.");
      else if (error.code === 2) setLocationMessage("Your current location could not be determined. Enter it manually.");
      else setLocationMessage(error.message || "Address lookup failed. Enter the address manually.");
    } finally {
      setLocating(false);
    }
  };

  const startNewAddress = () => {
    setForm(emptyAddress);
    setEditingId("");
    setSaveForLater(true);
    setFormError("");
    setLocationMessage("");
    setShowForm(true);
  };

  const startEditing = (address) => {
    setForm(addressFromSaved(address));
    setEditingId(address._id);
    setSaveForLater(true);
    setFormError("");
    setShowForm(true);
  };

  const submitAddress = async (event) => {
    event.preventDefault();
    const normalized = { ...form, phone: form.phone.replace(/\D/g, ""), pincode: form.pincode.replace(/\D/g, "") };
    if (normalized.name.trim().length < 2) return setFormError("Enter the recipient’s full name.");
    if (!/^\d{10}$/.test(normalized.phone)) return setFormError("Enter a valid 10-digit mobile number.");
    if (!/^\d{6}$/.test(normalized.pincode)) return setFormError("Enter a valid 6-digit PIN code.");
    if (!normalized.house.trim() || !normalized.street.trim() || !normalized.city.trim() || !normalized.state.trim()) {
      return setFormError("House/flat, street, city, and state are required.");
    }

    try {
      const chosenAddress = saveForLater ? await onSaveAddress(normalized, editingId) : normalized;
      onSelectAddress(chosenAddress);
      setShowForm(false);
      setEditingId("");
      setFormError("");
    } catch (error) {
      setFormError(error.message || "Could not save this address.");
    }
  };

  return (
    <section className="checkout-address" aria-labelledby="checkout-address-heading">
      <div className="checkout-card-heading">
        <span className="checkout-eyebrow">STEP 2 · DELIVERY</span>
        <h2 id="checkout-address-heading" className="checkout-section-title">Where should we deliver?</h2>
        <p>Choose a saved address or add a new delivery location.</p>
      </div>

      {addresses.length > 0 && (
        <fieldset className="checkout-saved-addresses">
          <legend>Saved addresses</legend>
          {addresses.map((address) => {
            const selected = String(selectedAddress?._id) === String(address._id);
            return (
              <article className={`checkout-address-card${selected ? " is-selected" : ""}`} key={address._id}>
                <label className="checkout-address-choice">
                  <input
                    type="radio"
                    name="savedAddress"
                    checked={selected}
                    onChange={() => {
                      onSelectAddress(address);
                      setShowForm(false);
                      setEditingId("");
                    }}
                  />
                  <span className="checkout-address-label">{address.type || "Home"}</span>
                  {address.isDefault && <span className="checkout-default-badge">Default</span>}
                  <strong>{address.name}</strong>
                  <span>{formatAddress(address)}</span>
                  <small>+91 {address.phone}</small>
                </label>
                <div className="checkout-address-actions">
                  <button type="button" onClick={() => startEditing(address)}>Edit</button>
                  {!address.isDefault && <button type="button" onClick={() => onSetDefault(address._id)}>Set as default</button>}
                  <button type="button" className="is-danger" onClick={() => onDeleteAddress(address._id)}>Delete</button>
                </div>
              </article>
            );
          })}
        </fieldset>
      )}

      {!showForm && selectedAddress && (
        <div className="checkout-selected-address">
          <span className="checkout-selected-check" aria-hidden="true">✓</span>
          <div><strong>Delivering to {selectedAddress.name}</strong><p>{formatAddress(selectedAddress)}</p></div>
          <button type="button" onClick={startNewAddress}>Change</button>
        </div>
      )}

      {showForm ? (
        <form className="checkout-address-form" onSubmit={submitAddress} noValidate>
          <div className="checkout-address-form-top">
            <h3>{editingId ? "Edit delivery address" : "Add delivery details"}</h3>
            <button type="button" className="checkout-location-button" onClick={useCurrentLocation} disabled={locating}>
              <span aria-hidden="true">⌖</span> {locating ? "Finding you…" : "Use my current location"}
            </button>
          </div>
          {locationMessage && <p className="checkout-location-message" role="status">{locationMessage}</p>}

          <div className="checkout-form-grid">
            <label className="checkout-field">
              <span>Full name</span>
              <input autoComplete="name" name="name" value={form.name} onChange={updateForm} required maxLength={80} />
            </label>
            <label className="checkout-field">
              <span>10-digit mobile number</span>
              <div className="checkout-phone-input"><span>+91</span><input autoComplete="tel-national" name="phone" inputMode="numeric" value={form.phone} onChange={updateForm} required maxLength={10} /></div>
            </label>
            <label className="checkout-field">
              <span>PIN code</span>
              <input autoComplete="postal-code" name="pincode" inputMode="numeric" value={form.pincode} onChange={updateForm} required maxLength={6} />
            </label>
            <label className="checkout-field">
              <span>House / flat number</span>
              <input autoComplete="address-line1" name="house" value={form.house} onChange={updateForm} required maxLength={120} />
            </label>
            <label className="checkout-field checkout-field-wide">
              <span>Street / colony</span>
              <input autoComplete="address-line2" name="street" value={form.street} onChange={updateForm} required maxLength={160} />
            </label>
            <label className="checkout-field checkout-field-wide">
              <span>Landmark <small>optional</small></span>
              <input name="landmark" value={form.landmark} onChange={updateForm} maxLength={120} />
            </label>
            <label className="checkout-field">
              <span>City</span>
              <input autoComplete="address-level2" name="city" value={form.city} onChange={updateForm} required maxLength={80} />
            </label>
            <label className="checkout-field">
              <span>State</span>
              <input autoComplete="address-level1" name="state" value={form.state} onChange={updateForm} required maxLength={80} />
            </label>
          </div>

          <fieldset className="checkout-address-types">
            <legend>Address type</legend>
            {["Home", "Work", "Other"].map((type) => (
              <label key={type} className={form.type === type ? "is-selected" : ""}>
                <input type="radio" name="addressType" value={type} checked={form.type === type} onChange={() => setForm((current) => ({ ...current, type }))} />
                {type}
              </label>
            ))}
          </fieldset>

          {form.location && (
            <div className="checkout-map-preview">
              <span className="checkout-map-pin" aria-hidden="true">⌖</span>
              <div><strong>Location pin captured</strong><small>{form.location.latitude.toFixed(5)}, {form.location.longitude.toFixed(5)}</small></div>
              <a href={`https://www.openstreetmap.org/?mlat=${form.location.latitude}&mlon=${form.location.longitude}#map=17/${form.location.latitude}/${form.location.longitude}`} target="_blank" rel="noreferrer">Preview map</a>
            </div>
          )}

          <label className="checkout-save-address">
            <input type="checkbox" checked={saveForLater} onChange={(event) => setSaveForLater(event.target.checked)} />
            Save this address for future orders
          </label>
          {formError && <p className="checkout-inline-error" role="alert">{formError}</p>}
          <div className="checkout-address-form-actions">
            <button type="submit" className="primary-btn" disabled={loading}>{editingId ? "Save address changes" : "Use this address"}</button>
            {addresses.length > 0 && <button type="button" className="secondary-btn" onClick={() => { setShowForm(false); setEditingId(""); }}>Cancel</button>}
          </div>
          <p className="checkout-geocode-credit">Location lookup is optional. Coordinates are used only to fill this form. © OpenStreetMap contributors.</p>
        </form>
      ) : (
        <button type="button" className="checkout-add-address" onClick={startNewAddress}>＋ Add another address</button>
      )}
      {loading && <span className="checkout-quote-status" role="status">Loading saved addresses…</span>}
    </section>
  );
}

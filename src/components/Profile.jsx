import { useState, useEffect } from "react";
import PageWrapper from "./PageWrapper";
import {
  getUserProfile,
  saveUserProfile
} from "../utils/expenseLogic";

export default function Profile() {
  const [profile, setProfile] = useState({
    fullName: "",
    email: "",
    phone: "",
    currency: "INR",
    monthlyBudget: "",
    bio: ""
  });

  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    const existingProfile = getUserProfile();
    if (existingProfile) {
      setProfile(existingProfile);
    }
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setProfile((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    saveUserProfile(profile);
    setSavedMessage("Profile updated successfully!");
    setTimeout(() => setSavedMessage(""), 2500);
  };

  return (
    <PageWrapper>
      <div className="profile-page">
        <div className="profile-card">
          <div className="profile-header">
            <h1>My Profile</h1>
            <p>Manage your personal details and preferences</p>
          </div>

          <form className="profile-form" onSubmit={handleSave}>
            <div className="profile-grid">
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  name="fullName"
                  value={profile.fullName}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                />
              </div>

              <div className="form-group">
                <label>Email Address</label>
                <input
                  type="email"
                  name="email"
                  value={profile.email}
                  onChange={handleChange}
                  placeholder="Enter your email"
                />
              </div>

              <div className="form-group">
                <label>Phone Number</label>
                <input
                  type="text"
                  name="phone"
                  value={profile.phone}
                  onChange={handleChange}
                  placeholder="Enter your phone number"
                />
              </div>

              <div className="form-group">
                <label>Preferred Currency</label>
                <select
                  name="currency"
                  value={profile.currency}
                  onChange={handleChange}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>

              <div className="form-group">
                <label>Monthly Budget</label>
                <input
                  type="number"
                  name="monthlyBudget"
                  value={profile.monthlyBudget}
                  onChange={handleChange}
                  placeholder="Enter monthly budget"
                />
              </div>
            </div>

            <div className="form-group full-width">
              <label>Bio</label>
              <textarea
                name="bio"
                rows="4"
                value={profile.bio}
                onChange={handleChange}
                placeholder="Write a short bio..."
              />
            </div>

            <div className="profile-actions">
              <button type="submit" className="save-profile-btn">
                Save Profile
              </button>
            </div>

            {savedMessage && <p className="profile-success">{savedMessage}</p>}
          </form>
        </div>
      </div>
    </PageWrapper>
  );
}
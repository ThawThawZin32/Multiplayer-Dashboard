import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import "./App.css";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(
  /\/$/,
  "",
);
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || new URL(API_URL).origin;

const emptyRecord = { name: "", age: "", phone: "" };

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      `Could not reach the API at ${API_URL}. Check that the backend is running and allows this page through CORS.`,
    );
  }
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("json")) {
    throw new Error(
      `The API at ${API_URL}${path} returned a non-JSON response (HTTP ${response.status}). Check the API URL and make sure this is not a frontend/login page.`,
    );
  }
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "The request could not be completed.");
  }

  return result;
}

function App() {
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState(emptyRecord);
  const [editingId, setEditingId] = useState(null);
  const [serverConnected, setServerConnected] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    let active = true;
    const socket = io(SOCKET_URL);

    async function loadRecords() {
      try {
        await request("/health");
        const result = await request("/records");
        if (active) {
          setRecords(result.records);
          setServerConnected(true);
          setError("");
        }
      } catch (requestError) {
        if (active) {
          setServerConnected(false);
          setError(requestError.message);
        }
      }
    }

    async function refreshRecords() {
      try {
        const result = await request("/records");
        if (active) {
          setRecords(result.records);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.message);
        }
      }
    }

    function handleConnect() {
      setSocketConnected(true);
    }

    function handleDisconnect() {
      setSocketConnected(false);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleDisconnect);
    socket.on("records:changed", refreshRecords);
    loadRecords();

    return () => {
      active = false;
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleDisconnect);
      socket.off("records:changed", refreshRecords);
      socket.disconnect();
    };
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((currentForm) => ({ ...currentForm, [name]: value }));
  }

  function resetForm() {
    setForm(emptyRecord);
    setEditingId(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setNotice("");
    setError("");

    const payload = {
      name: form.name.trim(),
      age: Number(form.age),
      phone: form.phone.trim(),
    };

    if (!payload.name || form.age === "" || !Number.isInteger(payload.age) || payload.age < 0 || !payload.phone) {
      setError("Enter a name, a valid age, and a phone number.");
      return;
    }

    setIsSaving(true);
    try {
      if (editingId) {
        const result = await request(`/records/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setRecords((currentRecords) =>
          currentRecords.map((record) => (record._id === editingId ? result.record : record)),
        );
        setNotice("Data updated successfully.");
      } else {
        const result = await request("/records", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setRecords((currentRecords) => [result.record, ...currentRecords]);
        setNotice("Data added successfully.");
      }
      setServerConnected(true);
      resetForm();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  function beginEdit(record) {
    setForm({
      name: record.name,
      age: String(record.age),
      phone: record.phone,
    });
    setEditingId(record._id);
    setNotice("");
    setError("");
    document.getElementById("name")?.focus();
  }

  async function handleDelete(id) {
    setError("");
    setNotice("");
    setDeletingId(id);
    try {
      await request(`/records/${id}`, { method: "DELETE" });
      setRecords((currentRecords) => currentRecords.filter((record) => record._id !== id));
      if (editingId === id) resetForm();
      setNotice("Data deleted successfully.");
      setServerConnected(true);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeletingId(null);
    }
  }

  let connectionLabel = "Connecting to the server...";
  let connectionClass = "";
  if (serverConnected && socketConnected) {
    connectionLabel = "Connected with Socket.IO.";
    connectionClass = "is-connected";
  } else if (serverConnected) {
    connectionLabel = "API connected; reconnecting to Socket.IO...";
    connectionClass = "is-reconnecting";
  } else if (error) {
    connectionLabel = "API request failed.";
  }

  return (
    <main className="page">
      <section className="crud-card" aria-labelledby="page-title">
        <header className="page-header">
          <span className="eyebrow">RECORD MANAGER</span>
          <h1 id="page-title">CRUD Operations</h1>
          <p>Keep your information organized in one place.</p>
        </header>

        <form className="record-form" onSubmit={handleSubmit}>
          <label htmlFor="name">Name</label>
          <input
            id="name"
            name="name"
            type="text"
            placeholder="Enter name"
            value={form.name}
            onChange={handleChange}
            required
            maxLength="100"
          />

          <label htmlFor="age">Age</label>
          <input
            id="age"
            name="age"
            type="number"
            min="0"
            step="1"
            placeholder="Enter age"
            value={form.age}
            onChange={handleChange}
            required
          />

          <label htmlFor="phone">Phone</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            placeholder="Enter phone number"
            value={form.phone}
            onChange={handleChange}
            required
            maxLength="30"
          />

          <div className="form-actions">
            <button className="primary-button" type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : editingId ? "Update Data" : "Add Data"}
            </button>
            {editingId && (
              <button className="cancel-button" type="button" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
          <p className={`connection-status ${connectionClass}`} role="status">
            <span className="status-dot" aria-hidden="true" />
            {connectionLabel}
          </p>
          {notice && <p className="notice-message" role="status">{notice}</p>}
          {error && <p className="error-message" role="alert">{error}</p>}
        </form>

        <section className="records-section" aria-labelledby="records-title">
          <div className="table-heading">
            <div>
              <h2 id="records-title">Your data</h2>
              <p>{records.length} {records.length === 1 ? "record" : "records"}</p>
            </div>
          </div>

          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Age</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.length === 0 ? (
                  <tr>
                    <td className="empty-state" colSpan="4">
                      No data yet. Add a record using the form above.
                    </td>
                  </tr>
                ) : (
                  records.map((record) => (
                    <tr key={record._id}>
                      <td className="record-name">{record.name}</td>
                      <td>{record.age}</td>
                      <td>{record.phone}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="edit-button"
                            type="button"
                            onClick={() => beginEdit(record)}
                            aria-label={`Edit ${record.name}`}
                          >
                            Edit
                          </button>
                          <button
                            className="delete-button"
                            type="button"
                            onClick={() => handleDelete(record._id)}
                            disabled={deletingId === record._id}
                            aria-label={`Delete ${record.name}`}
                          >
                            {deletingId === record._id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </section>
      <footer className="page-footer">Simple records, clearly organized.</footer>
    </main>
  );
}

export default App;

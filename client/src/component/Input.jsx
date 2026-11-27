import PropTypes from "prop-types";

export default function Input({
  name,
  placeholder,
  handleInput,
  type = "text",
  min,
}) {
  return (
    <div>
      <input
        name={name}
        type={type}
        min={min}
        onChange={handleInput}
        className="input-field"
        placeholder={placeholder}
      />
    </div>
  );
}

Input.propTypes = {
  name: PropTypes.string.isRequired,
  placeholder: PropTypes.string.isRequired,
  handleInput: PropTypes.func.isRequired,
  type: PropTypes.string,
  min: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

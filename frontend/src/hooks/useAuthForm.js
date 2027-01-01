import { useState } from "react";

export function useAuthForm({ initialValues, validate, onValid, toFieldErrors }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = ({ target: { name, value } }) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
    setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const form = event.currentTarget;
    const result = validate(values);
    setErrors(result.errors);
    setFormError("");

    const invalid = Object.keys(result.errors).find((key) => result.errors[key]);
    if (invalid) {
      form.elements[invalid].focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await onValid(result.payload);
    } catch (error) {
      const fieldErrors = toFieldErrors?.(error);
      if (fieldErrors) setErrors(fieldErrors);
      else setFormError(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldProps = (name) => ({
    id: name,
    value: values[name],
    error: errors[name],
    readOnly: isSubmitting,
    onChange: handleChange,
  });

  return { values, formError, isSubmitting, handleSubmit, fieldProps };
}

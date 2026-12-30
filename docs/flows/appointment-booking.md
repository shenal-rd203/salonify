# Appointment Booking Flow

## Purpose

This document defines the customer appointment-booking flow for the salon platform.

The booking experience should be simple and require as few steps as possible.

---

## User Flow

```mermaid
flowchart TD
    A[Customer scans QR code or opens salon link]
    --> B[Salon Landing Page]

    B --> C[Services Section]

    C --> D[Customer selects Book for a service]

    D --> E[selects an available professional and any option]

    E --> F[Date & Time Selection]

    F --> G[Customer chooses available date and time]

    G --> H[Enter name and phone number]

    H --> I[Create appointment]

    I --> J[Send WhatsApp confirmation with cancellation link]
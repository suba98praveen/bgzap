// DOM Elements
const contactForm = document.getElementById("contactForm");
const faqItems = document.querySelectorAll(".faq-item");
const faqBtn = document.querySelector(".faq-btn");

const CONTACT_API_URL = "/contact";

// ========== FAQ TOGGLE FUNCTIONALITY ==========
faqItems.forEach((item) => {
  const question = item.querySelector(".faq-question");

  if (question) {
    question.addEventListener("click", () => {
      const isExpanded = question.getAttribute("aria-expanded") === "true";

      // Close other items so only one FAQ stays open
      faqItems.forEach((otherItem) => {
        if (otherItem !== item && otherItem.classList.contains("active")) {
          otherItem.classList.remove("active");

          const otherQuestion = otherItem.querySelector(".faq-question");
          if (otherQuestion) {
            otherQuestion.setAttribute("aria-expanded", "false");
          }

          const otherIcon = otherItem.querySelector(".faq-toggle");
          if (otherIcon) {
            otherIcon.textContent = "+";
          }
        }
      });

      // Toggle current FAQ item
      item.classList.toggle("active");
      question.setAttribute("aria-expanded", String(!isExpanded));

      const icon = item.querySelector(".faq-toggle");
      if (icon) {
        icon.textContent = item.classList.contains("active") ? "−" : "+";
      }
    });
  }
});

// ========== FORM SUBMIT HANDLER ==========
if (contactForm) {
  contactForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const name = this.querySelector("#fullName")?.value.trim();
    const email = this.querySelector("#emailAddress")?.value.trim();
    const subject = this.querySelector("#messageSubject")?.value.trim();
    const message = this.querySelector("#messageContent")?.value.trim();

    if (!name || !email || !subject || !message) {
      showMessage("Please fill in all fields before submitting.", "error");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      showMessage("Please enter a valid email address.", "error");
      return;
    }

    const submitBtn = this.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn.innerHTML;

    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
    submitBtn.disabled = true;
    contactForm.classList.add("submitting");

    try {
      const response = await fetch(CONTACT_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name,
          email,
          subject,
          message
        })
      });

      let result = {};

      try {
        result = await response.json();
      } catch (jsonError) {
        result = {};
      }

      if (!response.ok) {
        throw new Error(result.error || "Message could not be sent. Please try again.");
      }

      showMessage(
        result.message || "Thank you! Your message has been sent successfully.",
        "success"
      );

      contactForm.reset();

      if (typeof gtag !== "undefined") {
        gtag("event", "form_submit", {
          event_category: "contact",
          event_label: "Contact form email sent"
        });
      }
    } catch (error) {
      showMessage(
        error.message || "Could not send your message right now. Please email bgremoverkit@gmail.com directly.",
        "error"
      );
    } finally {
      submitBtn.innerHTML = originalBtnText;
      submitBtn.disabled = false;
      contactForm.classList.remove("submitting");
    }
  });
}

// ========== SHOW MESSAGE FUNCTION ==========
function showMessage(message, type) {
  const existingMessage = document.querySelector(".success-message, .error-message");

  if (existingMessage) {
    existingMessage.remove();
  }

  const messageDiv = document.createElement("div");
  messageDiv.className = type === "success" ? "success-message" : "error-message";
  messageDiv.innerHTML = `<i class="fa-solid fa-${
    type === "success" ? "check-circle" : "exclamation-circle"
  }"></i> ${message}`;

  const bottomRow = document.querySelector(".bottom-row");

  if (bottomRow) {
    bottomRow.parentNode.insertBefore(messageDiv, bottomRow.nextSibling);
  }

  setTimeout(() => {
    messageDiv.style.opacity = "0";
    messageDiv.style.transition = "opacity 0.3s ease";

    setTimeout(() => {
      messageDiv.remove();
    }, 300);
  }, 5000);
}

// ========== FAQ BUTTON REDIRECT ==========
if (faqBtn) {
  faqBtn.addEventListener("click", () => {
    const faqSection = document.querySelector(".faq-section");

    if (faqSection) {
      faqSection.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  });
}

// ========== ADD CURRENT YEAR TO FOOTER ==========
document.addEventListener("DOMContentLoaded", function () {
  const footerYear = document.querySelector(".footer-bottom p");

  if (footerYear) {
    const year = new Date().getFullYear();
    footerYear.innerHTML = footerYear.innerHTML.replace("2026", year);
  }

  const inputs = document.querySelectorAll(".input-group input, .input-group textarea");

  inputs.forEach((input) => {
    input.addEventListener("blur", function () {
      if (this.value.trim() !== "") {
        this.style.borderColor = "#bbf7d0";
      } else {
        this.style.borderColor = "#fecaca";
      }
    });

    input.addEventListener("focus", function () {
      this.style.borderColor = "#4f46ff";
    });
  });
});

// ========== TRACK PAGE VIEW FOR ANALYTICS ==========
if (typeof gtag !== "undefined") {
  gtag("event", "page_view", {
    page_title: "Contact Us - BG Remover Kit",
    page_location: window.location.href
  });
}

// ========== CONSOLE LOG FOR DEBUGGING ==========
console.log("Contact page loaded - Backend email sending enabled");
console.log("FAQ toggle functionality active");

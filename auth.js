
import { supabase } from './supabase.js';

const form = document.getElementById('authForm');
const nameField = document.getElementById('nameField');
const fullName = document.getElementById('fullName');
const businessField = document.getElementById('businessField');
const businessName = document.getElementById('businessName');
const email = document.getElementById('email');
const password = document.getElementById('password');
const submitBtn = document.getElementById('submitBtn');
const switchBtn = document.getElementById('switchBtn');
const switchLabel = document.getElementById('switchLabel');
const title = document.getElementById('formTitle');
const subtitle = document.getElementById('formSubtitle');
const message = document.getElementById('message');

let isSignup = false;

switchBtn.addEventListener('click', () => {
    isSignup = !isSignup;

    nameField.hidden = !isSignup;
    fullName.required = isSignup;
    businessField.hidden = !isSignup;
    businessName.required = isSignup;

    title.textContent = isSignup ? 'Create Account' : 'Welcome Back!';
    subtitle.textContent = isSignup
        ? 'Start managing your business with ShaktiKhata'
        : 'Sign in to manage your business';

    submitBtn.textContent = isSignup ? 'Create Account' : 'Sign In';
    switchLabel.textContent = isSignup
        ? 'Already have an account?'
        : "Don't have an account?";

    switchBtn.textContent = isSignup ? 'Sign In' : 'Sign Up';
    message.textContent = '';
});

form.addEventListener('submit', async (event) => {
    event.preventDefault();

    message.textContent = '';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Please wait...';

    try {
        const userEmail = email.value.trim();
        const userPassword = password.value;

        if (isSignup) {
            const { data, error } = await supabase.auth.signUp({
                email: userEmail,
                password: userPassword,
                options: {
                    data: {
                        full_name: fullName.value.trim(),
                        business_name:businessName.value.trim()
                    }
                }
            });

            if (error) throw error;

            if (data.session) {
                window.location.href = 'index.html';
            } else {
                message.textContent =
                    'Account created! Please check your email to confirm your account.';
            }

        } else {
            const { error } = await supabase.auth.signInWithPassword({
                email: userEmail,
                password: userPassword
            });

            if (error) throw error;

            window.location.href = 'index.html';
        }

    } catch (error) {
        message.textContent = error.message;
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = isSignup ? 'Create Account' : 'Sign In';
    }
});

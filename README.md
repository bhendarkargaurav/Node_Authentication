

## Complete Authentication Only 

# Regester New User:
# Verify the user and complete regestration:
    - (jwt 2-token authentication access token, refresh token)
    - access token in browser memory(short lived) & refresh token in cookies(long lived)
    - as we set token here only so after regestration no need to login again(at this time). 
# Resend Otp:
# User Login:
    - email, password
    - bcrypt.compare(pwd, hashpassword) to compare the password
    - we are updating refresh token if existing if not create new refresh token & set in    cookies
    - access token in response.

# Refresh Access Token:
    - refresh token reuse protection
    - storedToken.revoked = true;  (login again)
    - One-token-per-user design, One active refresh token per user

# IsLoggedIn:
# User Logout:
# forgot password:
# Reset password:
# Set Avatar:
# Update Profile:
# Get Profile to show on user profile page:
# otpLoginController:
# verifyLoginOtp;



# Google login:
     - How To test
    - go to browser type htt -> http://localhost:3006/api/auth/google-login and continue
     - https://chatgpt.com/share/6936c5d1-1e68-8001-b4b5-ac618e4a20b1(gpt link)

    - as google cred of company google accound how i able to login
    - “Hey Google, Rahul wants to log into Gaurav’s App using his Google account.”
    - Google says to Rahul:
    - “Do you allow Gaurav’s App to access your email and profile info?”
    - Think of it like:
    Your app (with client ID/secret) is a trusted gatekeeper registered at Google.
    When Rahul arrives, he tells Google “I want to enter Gaurav’s app”.
    Google checks who you are (via your client ID/secret),
    verifies Rahul’s identity,
# Google Redirect
    


## Management Roles(handle by owner/admin):

# manageRole:
# getUserDetails:
# changeUserType:
# paymentHistory:
# deleteUser:
# getAllUsers:
# Create Account by admin (direct create accoiund for user with going from regester & login)




# revocked : true
- That refresh token cannot be used again to generate a new access token


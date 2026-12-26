
import { supabase } from './supabase.js';

async function loadUserProfile() {
    const { data: { user }, error: userError } =
        await supabase.auth.getUser();

    if (userError || !user) {
        window.location.href = 'auth.html';
        return;
    }

    // Get profile
    const { data: profile, error: profileError } =
        await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', user.id)
            .maybeSingle();

    if (profileError) {
        console.error('Profile error:', profileError);
    }

    // Get membership
    const { data: membership, error: memberError } =
        await supabase
            .from('business_members')
            .select('business_id')
            .eq('user_id', user.id)
            .limit(1)
            .maybeSingle();

    if (memberError) {
        console.error('Membership error:', memberError);
    }

    // Get business name
    let businessName = 'My Workspace';

    if (membership?.business_id) {
        const { data: business, error: businessError } =
            await supabase
                .from('businesses')
                .select('name')
                .eq('id', membership.business_id)
                .maybeSingle();

        if (businessError) {
            console.error('Business error:', businessError);
        } else if (business?.name) {
            businessName = business.name;
        }
    }

    // Use profile name, then Auth metadata as fallback
    const name =
        profile?.full_name?.trim() ||
        user.user_metadata?.full_name?.trim() ||
        'User';

    // Display information
    document.getElementById('profileName').textContent = name;
    document.getElementById('profileBusiness').textContent = businessName;
    document.getElementById('profileAvatar').textContent =
        name.charAt(0).toUpperCase();
}

loadUserProfile();
